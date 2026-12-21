import { embedText } from './embeddings.js';
import { searchSimilar, searchByKeywords, searchByMetadata } from './vectorStore.js';
import { RRF_K, RRF_WEIGHTS, SEMANTIC_THRESHOLD, SOURCE_HINT_BOOST } from '../config/retrieval.js';
import { STOP_WORDS } from '../utils/text.js';
import { getErrorMessage } from '../utils/errors.js';
import { createLogger } from '../utils/logger.js';
import type { DataSource, SearchResult } from '../types/index.js';

const log = createLogger('retriever');

interface RetrievalOptions {
  limit?: number;
  /** The visitor's previous message, used when the query only makes sense with it. */
  previousMessage?: string;
  signal?: AbortSignal;
}

/** Bounds the work one long message can cause in the keyword search. */
const MAX_QUERY_TERMS = 12;

const TEMPORAL_NEWEST = /\b(most recent|latest|newest|last|current)\b/i;
const TEMPORAL_OLDEST = /\b(first|oldest|earliest|original)\b/i;

// Source detection patterns, first match wins. Whole words only: "intern"
// must not match "internet", nor "work" every question about how things work.
const SOURCE_HINTS: Array<{ pattern: RegExp; source: DataSource }> = [
  {
    pattern: /\b(newsletters?|articles?|undercover|wrote|written|publish(?:ed|es|ing)?)\b/i,
    source: 'newsletter',
  },
  {
    pattern:
      /\b(resume|experience|jobs?|career|compan(?:y|ies)|employers?|tjx|elastiq|intern(?:ed|ships?)?|work(?:ed|ing)? (?:at|for|history)|(?:do|did|does) (?:you|she|ashna) work)\b/i,
    source: 'resume',
  },
  {
    // "Ashna Jain" is a name, not a question about Jainism
    pattern:
      /\b(vegan|(?<!ashna )jain|jainism|dogs?|chocolates?|music|propinquity|hackathons?|shift up|twix|echo|divvy|parivartan)\b/i,
    source: 'general',
  },
];

const FOLLOW_UP_CUE =
  /^(?:and|also|but|why|what about|how about|what else|tell me more|more)\b|\b(?:it|its|that|those|these|they|them|the (?:first|last|other|previous|next|same) one|one before)\b/i;

/**
 * Extracts meaningful keywords from a query: no stop words, no surrounding
 * punctuation ("Divvy?" → "divvy"), no repeats.
 */
export function extractQueryTerms(query: string): string[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]+(?:[.+#_-]+[\p{L}\p{N}]+)*/gu) ?? [];
  const terms = words.filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  return [...new Set(terms)].slice(0, MAX_QUERY_TERMS);
}

/** Whether a message likely refers back to the one before it ("tell me more"). */
export function isFollowUp(query: string): boolean {
  return FOLLOW_UP_CUE.test(query.trim()) || extractQueryTerms(query).length === 0;
}

/**
 * Detects a request for the newest/oldest item of a source. Only newsletters
 * carry dates, so "current job" or "first job" is not one: ordering by date
 * would answer it with newsletter articles.
 */
export function detectTemporalIntent(
  query: string,
): { order: 'newest' | 'oldest'; source: DataSource; category: string } | null {
  if (detectSourceHint(query) !== 'newsletter') return null;
  const target = { source: 'newsletter', category: 'article_summary' } as const;
  if (TEMPORAL_OLDEST.test(query)) return { order: 'oldest', ...target };
  if (TEMPORAL_NEWEST.test(query)) return { order: 'newest', ...target };
  return null;
}

/**
 * Detects if the query hints at a specific source.
 */
export function detectSourceHint(query: string): DataSource | undefined {
  return SOURCE_HINTS.find((hint) => hint.pattern.test(query))?.source;
}

/**
 * Reciprocal Rank Fusion — merges results from multiple search strategies.
 *
 * Given ranked lists from different signals (semantic, keyword, temporal),
 * each document gets a fusion score:
 *   score = Σ (weight / (k + rank_in_list))
 *
 * where k is a constant (60 is standard) that prevents top results from
 * dominating too heavily.
 */
export function reciprocalRankFusion(
  rankedLists: Array<{ results: SearchResult[]; weight: number }>,
  k: number = RRF_K,
): SearchResult[] {
  const scoreMap = new Map<string, { result: SearchResult; fusionScore: number }>();

  for (const { results, weight } of rankedLists) {
    for (let rank = 0; rank < results.length; rank++) {
      const doc = results[rank];
      const id = doc.document.id;
      const contribution = weight / (k + rank + 1);

      if (scoreMap.has(id)) {
        scoreMap.get(id)!.fusionScore += contribution;
      } else {
        scoreMap.set(id, { result: doc, fusionScore: contribution });
      }
    }
  }

  return Array.from(scoreMap.values())
    .sort((a, b) => b.fusionScore - a.fusionScore)
    .map(({ result, fusionScore }) => ({ ...result, score: fusionScore }));
}

/**
 * The top `limit` results. If they all come from one source while others
 * matched too, the last place goes to the best result from another source.
 */
export function ensureSourceDiversity(results: SearchResult[], limit: number): SearchResult[] {
  const top = results.slice(0, limit);
  if (top.length < 2 || results.length <= limit) return top;

  const source = top[0].document.source;
  if (top.some((r) => r.document.source !== source)) return top;

  const other = results.find((r) => r.document.source !== source);
  return other ? [...top.slice(0, -1), other] : top;
}

/**
 * Hybrid retriever with Reciprocal Rank Fusion.
 *
 * Three search signals:
 * 1. Semantic search — cosine similarity on embeddings (meaning)
 * 2. Keyword search — tag/content matching on extracted terms (precision)
 * 3. Temporal search — chronological ordering, for dated sources (recency)
 *
 * Results are fused via RRF. If the query can't be embedded, keyword and
 * temporal search still run.
 */
export async function retrieve(
  query: string,
  { limit = 5, previousMessage, signal }: RetrievalOptions = {},
): Promise<SearchResult[]> {
  const searchText = previousMessage && isFollowUp(query) ? `${previousMessage}\n${query}` : query;
  const queryTerms = extractQueryTerms(searchText);
  const temporal = detectTemporalIntent(searchText);
  const sourceHint = detectSourceHint(searchText);

  let queryEmbedding: number[] | null = null;
  try {
    queryEmbedding = await embedText(searchText, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    log.warn('Could not embed query, using keyword search only', { error: getErrorMessage(err) });
  }

  const [semanticResults, keywordResults, temporalResults] = await Promise.all([
    // Low threshold — RRF will rank appropriately
    queryEmbedding
      ? searchSimilar(queryEmbedding, { limit: limit * 3, threshold: SEMANTIC_THRESHOLD })
      : [],
    searchByKeywords(queryTerms, { limit: limit * 2, queryEmbedding }),
    temporal
      ? searchByMetadata({
          source: temporal.source,
          category: temporal.category,
          orderBy: temporal.order,
          limit: 3,
          queryEmbedding,
        })
      : [],
  ]);

  const fused = reciprocalRankFusion([
    { results: semanticResults, weight: RRF_WEIGHTS.semantic },
    { results: keywordResults, weight: RRF_WEIGHTS.keyword },
    { results: temporalResults, weight: RRF_WEIGHTS.temporal },
  ]);

  // If the query hints at a specific source, boost those results
  if (sourceHint) {
    for (const r of fused) {
      if (r.document.source === sourceHint) r.score *= SOURCE_HINT_BOOST;
    }
    fused.sort((a, b) => b.score - a.score);
  }

  // "Latest" is a question about dates, which only the temporal search knows.
  // Its first result is the answer, however well others match otherwise.
  const answerId = temporalResults[0]?.document.id;
  if (answerId) {
    fused.sort((a, b) => Number(b.document.id === answerId) - Number(a.document.id === answerId));
  }

  // Asking about one source is a reason not to mix in others
  return sourceHint ? fused.slice(0, limit) : ensureSourceDiversity(fused, limit);
}
