import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult, StreamEvent } from '../types/index.js';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  retrieve: vi.fn(),
  planQuery: vi.fn(),
  execute: vi.fn(),
  addMessages: vi.fn(),
}));

vi.mock('../config/openai.js', () => ({
  openai: { chat: { completions: { create: mocks.create } } },
}));
vi.mock('../rag/retriever.js', async (original) => ({
  ...(await original<typeof import('../rag/retriever.js')>()),
  retrieve: mocks.retrieve,
}));
vi.mock('./planner.js', () => ({ planQuery: mocks.planQuery }));
vi.mock('../tools/registry.js', () => ({
  toolRegistry: {
    getOpenAITools: () => [{ type: 'function', function: { name: 'lookup' } }],
    execute: mocks.execute,
  },
}));
vi.mock('./memory.js', async (original) => ({
  ...(await original<typeof import('./memory.js')>()),
  addMessages: mocks.addMessages,
}));

const { runAgent } = await import('./agent.js');

async function* turn(delta: { content?: string; tool?: boolean }) {
  if (delta.content) yield { choices: [{ delta: { content: delta.content } }] };
  if (delta.tool) {
    const call = { index: 0, id: 'c1', function: { name: 'lookup', arguments: '{}' } };
    yield { choices: [{ delta: { tool_calls: [call] } }] };
  }
}

function result(similarity: number): SearchResult {
  return {
    document: { id: 'd', source: 'resume', content: 'text', metadata: {} },
    score: 0.02,
    similarity,
  };
}

async function run(userMessage = 'what is your background?', signal?: AbortSignal) {
  const events: StreamEvent[] = [];
  const reply = await runAgent({
    sessionId: 's',
    history: [],
    userMessage,
    onStream: (e) => events.push(e),
    signal,
  });
  return { reply, events };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.retrieve.mockResolvedValue([]);
  mocks.planQuery.mockResolvedValue({ tools: ['lookup'], reasoning: '' });
  mocks.execute.mockResolvedValue({ success: true, data: { ok: 1 }, source: 'github' });
});

describe('runAgent', () => {
  it('shows tool errors to the model, but not to the visitor', async () => {
    mocks.execute.mockResolvedValue({
      success: false,
      data: null,
      source: 'github',
      error: 'boom',
    });
    mocks.create
      .mockReturnValueOnce(turn({ tool: true }))
      .mockReturnValueOnce(turn({ content: 'Hm' }));

    const { events } = await run();

    const messages = mocks.create.mock.calls[1][0].messages;
    expect(messages.find((m: { role: string }) => m.role === 'tool').content).toContain('boom');
    expect(JSON.stringify(events)).not.toContain('boom');
    expect(events.some((e) => e.type === 'sources')).toBe(false);
  });

  it('makes the last turn answer instead of calling more tools', async () => {
    mocks.create.mockImplementation(({ tool_choice }) =>
      tool_choice === 'none' ? turn({ content: 'Final' }) : turn({ tool: true }),
    );
    const { reply } = await run();
    expect(reply).toBe('Final');
    expect(mocks.create).toHaveBeenCalledTimes(5);
  });

  it('never sends or stores an empty reply', async () => {
    mocks.create.mockImplementation(() => turn({}));
    const { reply, events } = await run();
    expect(reply).not.toBe('');
    expect(events).toContainEqual({ type: 'token', data: reply });
  });

  it('stores exactly what the visitor saw, across turns', async () => {
    mocks.create
      .mockReturnValueOnce(turn({ content: 'Checking.', tool: true }))
      .mockReturnValueOnce(turn({ content: 'Done.' }));
    const { reply, events } = await run();
    const seen = events.flatMap((e) => (e.type === 'token' ? e.data : [])).join('');
    expect(seen).toBe('Checking.\nDone.');
    expect(reply).toBe(seen);
    expect(mocks.addMessages.mock.calls[0][1]).toMatchObject([
      { role: 'user' },
      { role: 'assistant', content: seen },
    ]);
  });

  it('only skips the planner for results that are really similar', async () => {
    mocks.create.mockImplementation(() => turn({ content: 'x' }));
    mocks.retrieve.mockResolvedValue([result(0.2)]);
    await run();
    expect(mocks.planQuery).toHaveBeenCalledTimes(1);

    mocks.retrieve.mockResolvedValue([result(0.6)]);
    await run();
    expect(mocks.planQuery).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.lastCall![0].messages[0].content).toContain('relevance: high');

    await run('show me your recent commits');
    expect(mocks.planQuery).toHaveBeenCalledTimes(2);
  });

  it('stores nothing when the turn fails or the visitor leaves', async () => {
    mocks.create.mockRejectedValueOnce(new Error('down'));
    await expect(run()).rejects.toThrow('down');

    const ac = new AbortController();
    mocks.create.mockImplementation(() => {
      ac.abort();
      return turn({ content: 'x' });
    });
    await expect(run('hello there', ac.signal)).rejects.toThrow();
    expect(mocks.addMessages).not.toHaveBeenCalled();
  });
});
