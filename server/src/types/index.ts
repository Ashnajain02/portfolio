import type { z } from 'zod';

// ============================================================
// Unified data document — all data sources normalize to this
// ============================================================
export interface DataDocument {
  id: string;
  source: DataSource;
  content: string;
  metadata: DocumentMetadata;
}

export interface DocumentMetadata {
  /** ISO 8601 timestamp. Used for chronological ordering — must be sortable. */
  timestamp?: string;
  /** Human-readable date string. Used for display only, never for ordering. */
  displayDate?: string;
  tags?: string[];
  category?: string;
  title?: string;
  url?: string;
  sourceRef?: string;
  [key: string]: unknown;
}

export type DataSource = 'resume' | 'journal' | 'github' | 'newsletter' | 'general';

// ============================================================
// Chat types
// ============================================================
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

export interface ChatSession {
  id: string;
  messages: ChatMessage[];
  createdAt: number;
  lastActiveAt: number;
}

// ============================================================
// Tool system types
// ============================================================
/**
 * Tool definition. The input schema is a zod schema — both the source of
 * truth for runtime validation and the source for the JSON Schema that
 * OpenAI's function-calling API sees.
 */
export interface ToolDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  description: string;
  inputSchema: TSchema;
  execute: (args: z.infer<TSchema>, context: ToolContext) => Promise<ToolResult>;
}

/** What a tool needs to know about the chat turn it runs in. */
export interface ToolContext {
  /** Aborts when the visitor disconnects. */
  signal?: AbortSignal;
  /** The visitor's IANA timezone. */
  timezone?: string;
}

export interface ToolResult {
  success: boolean;
  data: unknown;
  source: DataSource;
  error?: string;
}

// ============================================================
// Agent types
// ============================================================
export interface AgentPlan {
  tools: string[];
  reasoning: string;
}

// ============================================================
// Streaming types
// ============================================================
export type StreamEvent =
  | { type: 'session'; data: string }
  | { type: 'plan'; data: AgentPlan }
  | { type: 'tool_call'; data: { id: string; name: string; arguments: Record<string, unknown> } }
  | { type: 'tool_result'; data: { name: string; success: boolean } }
  | { type: 'token'; data: string }
  | { type: 'sources'; data: string[] }
  | { type: 'done'; data: null }
  | { type: 'error'; data: string };

// ============================================================
// Vector store types
// ============================================================
export interface SearchResult {
  document: DataDocument;
  /** Ranking score. Only meaningful relative to other results of the same search. */
  score: number;
  /** Cosine similarity to the query, in [0, 1]. Absent when the query couldn't be embedded. */
  similarity?: number;
}
