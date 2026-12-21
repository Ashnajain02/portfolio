import { EMBEDDING_DIMENSIONS } from '../config/constants.js';
import { getPool } from '../db/pool.js';
import { createLogger } from '../utils/logger.js';
import type { DataDocument, DataSource, DocumentMetadata, SearchResult } from '../types/index.js';

const log = createLogger('vectorStore');

/**
 * Initializes the vector store schema.
 * Creates the documents table with pgvector extension if it doesn't exist.
 */
export async function initVectorStore(): Promise<void> {
  const db = getPool();

  await db.query('CREATE EXTENSION IF NOT EXISTS vector');

  await db.query(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata JSONB DEFAULT '{}',
      embedding vector(${EMBEDDING_DIMENSIONS}),
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Search is exact: at this size (~100 rows) a scan is instant. The previous
  // ivfflat index was built on an empty table, so its clusters were meaningless
  // and it could silently miss the best matches.
  await db.query('DROP INDEX IF EXISTS documents_embedding_idx');

  // Index for source filtering
  await db.query(`
    CREATE INDEX IF NOT EXISTS documents_source_idx
    ON documents (source)
  `);

  log.info('Schema initialized');
}

/** pgvector's text format. */
function toVector(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

/** Makes `%`, `_` and `\\` match literally in a LIKE pattern. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

interface DocumentRow {
  id: string;
  source: DataSource;
  content: string;
  metadata: DocumentMetadata;
  score: number;
  similarity: number | null;
}

function toSearchResult(row: DocumentRow): SearchResult {
  return {
    document: {
      id: row.id,
      source: row.source,
      content: row.content,
      metadata: row.metadata,
    },
    score: Number(row.score),
    similarity: row.similarity === null ? undefined : Number(row.similarity),
  };
}

/**
 * Atomically replaces every document of a source. Readers see either the old
 * set or the new one, and a failure keeps the old one. Returns how many
 * documents were removed.
 */
export async function replaceSource(
  source: DataSource,
  docs: DataDocument[],
  embeddings: number[][],
): Promise<number> {
  if (docs.length !== embeddings.length) {
    throw new Error(`Got ${embeddings.length} embeddings for ${docs.length} documents`);
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const removed = await client.query('DELETE FROM documents WHERE source = $1', [source]);
    for (const [i, doc] of docs.entries()) {
      await client.query(
        `INSERT INTO documents (id, source, content, metadata, embedding)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [doc.id, doc.source, doc.content, JSON.stringify(doc.metadata), toVector(embeddings[i])],
      );
    }
    await client.query('COMMIT');
    return removed.rowCount ?? 0;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Semantic search: finds the most similar documents to a query embedding.
 */
export async function searchSimilar(
  queryEmbedding: number[],
  { limit, threshold }: { limit: number; threshold: number },
): Promise<SearchResult[]> {
  const result = await getPool().query<DocumentRow>(
    `SELECT id, source, content, metadata,
       1 - (embedding <=> $1::vector) AS score,
       1 - (embedding <=> $1::vector) AS similarity
     FROM documents
     WHERE 1 - (embedding <=> $1::vector) > $2
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    [toVector(queryEmbedding), threshold, limit],
  );
  return result.rows.map(toSearchResult);
}

/**
 * Keyword search: ranks documents by how many query terms appear in their
 * content or tags. `queryEmbedding` only adds each result's similarity.
 */
export async function searchByKeywords(
  keywords: string[],
  { limit, queryEmbedding }: { limit: number; queryEmbedding: number[] | null },
): Promise<SearchResult[]> {
  if (keywords.length === 0) return [];

  const result = await getPool().query<DocumentRow>(
    `SELECT * FROM (
       SELECT id, source, content, metadata,
         1 - (embedding <=> $2::vector) AS similarity,
         (SELECT SUM(
            CASE WHEN content ILIKE term THEN 0.15 ELSE 0 END +
            CASE WHEN EXISTS (
              SELECT 1 FROM jsonb_array_elements_text(metadata->'tags') tag WHERE tag ILIKE term
            ) THEN 0.2 ELSE 0 END
          ) FROM unnest($1::text[]) term) AS score
       FROM documents
     ) matches
     WHERE score > 0
     ORDER BY score DESC, similarity DESC NULLS LAST
     LIMIT $3`,
    [
      keywords.map((kw) => `%${escapeLike(kw)}%`),
      queryEmbedding && toVector(queryEmbedding),
      limit,
    ],
  );
  return result.rows.map(toSearchResult);
}

/**
 * Metadata search: a source's documents of one category, by date. Used for
 * temporal queries ("latest newsletter") where semantic similarity is less
 * relevant than chronological order.
 */
export async function searchByMetadata({
  source,
  category,
  orderBy,
  limit,
  queryEmbedding,
}: {
  source: DataSource;
  category: string;
  orderBy: 'newest' | 'oldest';
  limit: number;
  queryEmbedding: number[] | null;
}): Promise<SearchResult[]> {
  const result = await getPool().query<DocumentRow>(
    `SELECT id, source, content, metadata, 1 AS score,
       1 - (embedding <=> $3::vector) AS similarity
     FROM documents
     WHERE source = $1 AND metadata->>'category' = $2
     ORDER BY metadata->>'timestamp' ${orderBy === 'newest' ? 'DESC' : 'ASC'} NULLS LAST
     LIMIT $4`,
    [source, category, queryEmbedding && toVector(queryEmbedding), limit],
  );
  return result.rows.map(toSearchResult);
}

/**
 * Returns document count by source for debugging.
 */
export async function getDocumentCounts(): Promise<Record<string, number>> {
  const db = getPool();
  const result = await db.query('SELECT source, COUNT(*) as count FROM documents GROUP BY source');
  return Object.fromEntries(
    result.rows.map((r: { source: string; count: string }) => [r.source, parseInt(r.count)]),
  );
}
