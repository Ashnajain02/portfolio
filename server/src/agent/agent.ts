import type OpenAI from 'openai';
import { openai } from '../config/openai.js';
import { AGENT_MODEL, MAX_TOOL_ITERATIONS } from '../config/constants.js';
import {
  LIVE_DATA_PATTERN,
  RAG_CONFIDENCE_THRESHOLD,
  RELEVANCE_THRESHOLDS,
} from '../config/retrieval.js';
import { toolRegistry } from '../tools/registry.js';
import { planQuery } from './planner.js';
import { detectSourceHint, isFollowUp, retrieve } from '../rag/retriever.js';
import { addMessages, selectContextMessages } from './memory.js';
import { createLogger } from '../utils/logger.js';
import { getErrorMessage } from '../utils/errors.js';
import type { ChatMessage, SearchResult, StreamEvent, ToolContext } from '../types/index.js';

const log = createLogger('agent');

export type StreamCallback = (event: StreamEvent) => void;

type OpenAITool = ReturnType<typeof toolRegistry.getOpenAITools>[number];

interface AgentRunOptions {
  sessionId: string;
  /** The conversation so far, without `userMessage`. */
  history: ChatMessage[];
  userMessage: string;
  onStream: StreamCallback;
  timezone?: string;
  signal?: AbortSignal;
}

// ============================================================
// Step 1 — System prompt
// ============================================================
function buildSystemPrompt(timezone: string | undefined, ragContext: string): string {
  const tz = timezone || 'UTC';
  const now = new Date();
  const localDate = now.toLocaleDateString('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const localTime = now.toLocaleTimeString('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const contextBlock = ragContext
    ? `\n\nRetrieved context (use this to answer — these are verified facts):\n${ragContext}`
    : '\n\nNo relevant context was found in the knowledge base.';

  return `You are Ashna Jain — a software engineer who builds full-stack products. Speak in first person.

Current date/time: ${localDate}, ${localTime} (${tz}).
${contextBlock}

You are a portfolio chatbot ONLY — not a general assistant. If asked to help with code, homework, or anything not about Ashna, say "I can only answer questions about Ashna and her work."

Response style — this is a terminal UI:
- 2-4 sentences max. No bullet lists unless asked.
- Lead with the answer. Be warm but concise.
- When mentioning projects, include their URLs if available in context.

Rules:
- ONLY state things explicitly present in the context or tool results. Never infer or assume.
- Each context item has a relevance tag (high/medium/low). "High" items can be trusted as direct answers. Use a "medium" item only if its text actually answers the question. "Low" relevance means the context is loosely related — do NOT use it to answer the question, say "I don't have that info" instead.
- If asked for opinions on external topics (companies, politics, news), say "I don't have a take on that" — you are Ashna's portfolio chatbot, not a general assistant.
- GitHub tools return only each repo's latest commits. If asked about commits older than those, say "that's outside my data window." Journal tools cover every entry, on any date.
- If a tool returns empty results for a date, say so honestly.
- If a tool returns an error, fix the arguments and retry if that could help. Otherwise say you couldn't look it up right now — never present an error as "there is no data".
- If tools are available and the context is insufficient, call them.
- When asked about "most recent" or "latest", use dates in the context to determine order.
- Convert UTC timestamps to ${tz}. Times already labelled with a timezone are local to it; don't convert them.
- Accept corrections gracefully.`;
}

// ============================================================
// Step 2 — RAG prefetch
// ============================================================
interface RagPhase {
  results: SearchResult[];
  context: string;
  attributedSources: string[];
}

function relevanceTag(result: SearchResult): 'high' | 'medium' | 'low' {
  const similarity = result.similarity ?? 0;
  if (similarity >= RELEVANCE_THRESHOLDS.high) return 'high';
  if (similarity >= RELEVANCE_THRESHOLDS.medium) return 'medium';
  return 'low';
}

async function prefetchRag(
  userMessage: string,
  history: ChatMessage[],
  signal: AbortSignal | undefined,
): Promise<RagPhase> {
  const previousMessage = history.findLast((m) => m.role === 'user')?.content;
  const results = await retrieve(userMessage, { limit: 5, previousMessage, signal });

  const context = results
    .map((r, i) => {
      const meta = r.document.metadata;
      const ref = meta.sourceRef ? ` | ${meta.sourceRef}` : '';
      const dateValue = meta.timestamp ? meta.timestamp.slice(0, 10) : meta.displayDate;
      const date = dateValue ? ` | ${dateValue}` : '';
      return `[${i + 1}] (${r.document.source}${ref}${date} | relevance: ${relevanceTag(r)})\n${r.document.content}`;
    })
    .join('\n\n');

  const attributedSources = results
    .slice(0, 2)
    .filter(
      (r) => relevanceTag(r) === 'high' || r.document.source === detectSourceHint(userMessage),
    )
    .map((r) => r.document.source);

  return { results, context, attributedSources };
}

// ============================================================
// Step 3 — Tool selection (planner or shortcut)
// ============================================================
async function selectTools(
  userMessage: string,
  history: ChatMessage[],
  rag: RagPhase,
  onStream: StreamCallback,
  signal: AbortSignal | undefined,
): Promise<OpenAITool[]> {
  const topSimilarity = Math.max(0, ...rag.results.map((r) => r.similarity ?? 0));
  const ragIsConfident = topSimilarity >= RAG_CONFIDENCE_THRESHOLD;
  const queryNeedsLiveData = LIVE_DATA_PATTERN.test(userMessage);
  // "What about the one before?" may need a tool the previous turn used.
  const isContinuation = history.length > 0 && isFollowUp(userMessage);

  if (ragIsConfident && !queryNeedsLiveData && !isContinuation) {
    onStream({ type: 'plan', data: { tools: [], reasoning: 'RAG confident, skipping planner' } });
    return [];
  }

  const ragSummary = rag.results
    .map((r) => `[${r.document.source}] ${r.document.content.slice(0, 150)}`)
    .join('\n');

  const plan = await planQuery(userMessage, history, ragSummary, signal);
  onStream({ type: 'plan', data: plan });

  return toolRegistry.getOpenAITools().filter((t) => plan.tools.includes(t.function.name));
}

// ============================================================
// Step 4 — Streaming turn (one LLM call; may emit tool calls)
// ============================================================
interface PendingToolCall {
  id: string;
  name: string;
  args: string;
}

interface StreamTurnResult {
  content: string;
  toolCalls: PendingToolCall[];
}

async function runStreamingTurn(
  messages: OpenAI.ChatCompletionMessageParam[],
  tools: OpenAITool[],
  allowToolCalls: boolean,
  onStream: StreamCallback,
  signal: AbortSignal | undefined,
): Promise<StreamTurnResult> {
  const response = await openai.chat.completions.create(
    {
      model: AGENT_MODEL,
      messages,
      ...(tools.length > 0 && { tools, tool_choice: allowToolCalls ? 'auto' : 'none' }),
      stream: true,
    },
    { signal },
  );

  const calls = new Map<number, PendingToolCall>();
  let content = '';

  for await (const chunk of response) {
    const delta = chunk.choices[0]?.delta;
    if (!delta) continue;

    if (delta.content) {
      content += delta.content;
      onStream({ type: 'token', data: delta.content });
    }

    if (delta.tool_calls) {
      for (const tc of delta.tool_calls) {
        const existing = calls.get(tc.index) ?? { id: '', name: '', args: '' };
        if (tc.id) existing.id = tc.id;
        if (tc.function?.name) existing.name = tc.function.name;
        if (tc.function?.arguments) existing.args += tc.function.arguments;
        calls.set(tc.index, existing);
      }
    }
  }

  return { content, toolCalls: Array.from(calls.values()) };
}

// ============================================================
// Step 5 — Execute tool calls and append results to message history
// ============================================================
async function executeToolCalls(
  { content, toolCalls }: StreamTurnResult,
  messages: OpenAI.ChatCompletionMessageParam[],
  onStream: StreamCallback,
  sources: Set<string>,
  context: ToolContext,
): Promise<void> {
  messages.push({
    role: 'assistant',
    content: content || null,
    tool_calls: toolCalls.map((tc) => ({
      id: tc.id,
      type: 'function' as const,
      function: { name: tc.name, arguments: tc.args },
    })),
  });

  for (const tc of toolCalls) {
    let parsedArgs: Record<string, unknown>;
    try {
      parsedArgs = JSON.parse(tc.args);
    } catch {
      parsedArgs = {};
    }

    onStream({ type: 'tool_call', data: { id: tc.id, name: tc.name, arguments: parsedArgs } });

    const result = await toolRegistry.execute(tc.name, parsedArgs, context);
    context.signal?.throwIfAborted();

    // The details stay on the server; error messages can be internal.
    onStream({ type: 'tool_result', data: { name: tc.name, success: result.success } });
    if (result.success) sources.add(result.source);
    else log.warn('Tool failed', { tool: tc.name, error: result.error });

    messages.push({
      role: 'tool',
      tool_call_id: tc.id,
      content: JSON.stringify(result.success ? result.data : { error: result.error }),
    });
  }
}

// ============================================================
// Orchestrator
// ============================================================
const EMPTY_REPLY_FALLBACK =
  "I couldn't put together an answer to that one. Could you try rephrasing it?";

/**
 * Pipeline:
 *   1. Prefetch RAG (embed → semantic + keyword + temporal search)
 *   2. Decide tools (skip planner if RAG is confident and no live-data signal)
 *   3. Build OpenAI messages with RAG context in the system prompt
 *   4. Loop: stream one LLM turn → execute any tool calls → re-stream → ...
 *   5. Persist question + answer, emit attributed sources + done
 */
export async function runAgent(options: AgentRunOptions): Promise<string> {
  const { sessionId, history, userMessage, onStream, timezone, signal } = options;
  const askedAt = Date.now();
  const sources = new Set<string>();

  const rag = await prefetchRag(userMessage, history, signal);
  for (const s of rag.attributedSources) sources.add(s);

  const tools = await selectTools(userMessage, history, rag, onStream, signal);

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: 'system', content: buildSystemPrompt(timezone, rag.context) },
    ...selectContextMessages(history).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userMessage },
  ];

  // Everything the visitor sees, which can span several turns.
  let reply = '';
  const emit = (text: string) => {
    reply += text;
    onStream({ type: 'token', data: text });
  };

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
    // The last turn has to answer with what it has instead of calling more tools.
    const allowToolCalls = iteration < MAX_TOOL_ITERATIONS - 1;
    let separator = reply ? '\n' : '';

    const turn = await runStreamingTurn(
      messages,
      tools,
      allowToolCalls,
      (event) => {
        if (event.type !== 'token') return onStream(event);
        emit(separator + event.data);
        separator = '';
      },
      signal,
    );

    if (turn.toolCalls.length === 0) break;
    await executeToolCalls(turn, messages, onStream, sources, { signal, timezone });
  }

  if (!reply.trim()) emit(EMPTY_REPLY_FALLBACK);

  // The visitor left, so they never saw the full answer: don't record it.
  signal?.throwIfAborted();
  try {
    await addMessages(sessionId, [
      { role: 'user', content: userMessage, timestamp: askedAt },
      { role: 'assistant', content: reply, timestamp: Date.now() },
    ]);
  } catch (err) {
    // The visitor already has the answer; only follow-ups lose context.
    log.error('Could not save the conversation', { sessionId, error: getErrorMessage(err) });
  }

  if (sources.size > 0) {
    onStream({ type: 'sources', data: Array.from(sources) });
  }
  onStream({ type: 'done', data: null });
  return reply;
}
