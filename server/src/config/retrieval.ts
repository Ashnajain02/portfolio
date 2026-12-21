/**
 * All retrieval tuning lives here. Adjust these numbers in one place
 * instead of hunting through agent.ts, retriever.ts, and vectorStore.ts.
 *
 * There are two scales, which must not be mixed:
 *   - Fused score: from ranks only. Good for ordering results, but the best of
 *     a set of bad matches scores as high as a perfect one.
 *   - Similarity: cosine between query and document. Says how relevant a
 *     result actually is, so the thresholds for trusting one use this.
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
// Agent — how much to trust a result (cosine similarity)
// ============================================================
/**
 * Relevance tags shown to the LLM next to each retrieved chunk. Measured with
 * text-embedding-3-small on this data: correct matches scored 0.25–0.64,
 * unrelated questions up to 0.28, so "medium" is a maybe.
 */
export const RELEVANCE_THRESHOLDS = {
  high: 0.35,
  medium: 0.24,
} as const;

/** Similarity above which we trust RAG alone and skip the planner round-trip. */
export const RAG_CONFIDENCE_THRESHOLD = 0.5;

/**
 * Live-data signal regex — even with confident RAG, these keywords force a
 * planner pass because they imply the answer depends on data not in the index.
 */
export const LIVE_DATA_PATTERN =
  /\b(journal\w*|entry|entries|moods?|streaks?|weather|songs?|listen\w*|commit\w*|github|repos?|repositor(?:y|ies)|readmes?|cod(?:e|ed|ing)|push(?:ed|es|ing)?|(?:last|this) (?:time|week|month|year)|today|yesterday|currently|right now|recent(?:ly)?|latest|lately)\b/i;
