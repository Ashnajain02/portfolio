/**
 * All retrieval tuning lives here. Adjust these numbers in one place
 * instead of hunting through agent.ts, retriever.ts, and vectorStore.ts.
 *
 * Score scales depend on the source:
 *   - Semantic similarity: cosine in [0, 1], typical range 0.1–0.5
 *   - After RRF fusion: contributions sum to weight/(k+rank), much smaller
 *   - Keyword score: hand-tuned 0–0.4 range from searchByKeywords
 *
 * Thresholds below operate on POST-fusion scores unless noted.
 */

// ============================================================
// Vector store search
// ============================================================
/** Cosine-similarity floor for semantic search before fusion. Low — RRF re-ranks. */
export const SEMANTIC_THRESHOLD = 0.15;

// ============================================================
// Reciprocal Rank Fusion
// ============================================================
/** Standard RRF k — prevents top-1 from dominating. */
export const RRF_K = 60;

/** Per-signal weights. Higher = signal contributes more to fused score. */
export const RRF_WEIGHTS = {
  semantic: 1.0, // primary signal — meaning matters most
  keyword: 0.7, // precision boost on tag/content matches
  temporal: 1.5, // honored when query is explicitly time-scoped
} as const;

/** Multiplier applied to results whose source matches a query hint. */
export const SOURCE_HINT_BOOST = 1.3;

// ============================================================
// Agent — RAG context relevance tagging
// ============================================================
/**
 * Post-fusion score thresholds used to tag retrieved chunks for the LLM.
 * Higher score → "high" relevance → LLM should trust as a direct answer.
 * Below MIN_FINAL_SCORE we don't even attribute the source.
 */
export const RELEVANCE_THRESHOLDS = {
  high: 0.015,
  medium: 0.008,
  attribute: 0.005, // below this, don't even attribute the source
} as const;

// ============================================================
// Planner skip — when RAG is confident enough to bypass the planner
// ============================================================
/** Top-1 RAG score above which we trust RAG alone (save planner round-trip). */
export const RAG_CONFIDENCE_THRESHOLD = 0.012;

/**
 * Live-data signal regex — even with confident RAG, these keywords force a
 * planner pass because they imply the answer depends on data not in the index.
 */
export const LIVE_DATA_PATTERN =
  /\b(journal|mood|streak|weather|song|commit|github|repo|readme|code|coding|push|last time|this week|this month|currently|recently|latest)\b/i;
