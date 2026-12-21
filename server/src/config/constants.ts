import { env } from './env.js';

// LLM models — runtime-configurable via env
export const AGENT_MODEL = env.AGENT_MODEL;
export const PLANNER_MODEL = env.PLANNER_MODEL;
export const EMBEDDING_MODEL = 'text-embedding-3-small';
export const EMBEDDING_DIMENSIONS = 1536;

// Agent limits
export const MAX_TOOL_ITERATIONS = 5;
// Conversation history sent to the LLM
export const MAX_CONTEXT_MESSAGES = 20;
export const MAX_TOKEN_ESTIMATE_CHARS = 24000; // ~6000 tokens * 4 chars/token

// Cache TTLs (ms)
export const CACHE_TTL_SHORT = 5 * 60 * 1000; // 5 min — journal stats
export const CACHE_TTL_MEDIUM = 10 * 60 * 1000; // 10 min — github data
export const MAX_CACHE_ENTRIES = 100;

// Pagination safety
export const MAX_PAGINATION_PAGES = 20;

// GitHub
export const GITHUB_USERNAME = env.GITHUB_USERNAME;
