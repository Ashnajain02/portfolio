import pg from 'pg';
import { env } from '../config/env.js';
import { EMBEDDING_DIMENSIONS } from '../config/constants.js';
import { createLogger } from '../utils/logger.js';
import type { DataDocument, DataSource, SearchResult } from '../types/index.js';

const log = createLogger('vectorStore');

const { Pool } = pg;

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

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

  // Index for fast cosine similarity search
  await db.query(`
    CREATE INDEX IF NOT EXISTS documents_embedding_idx
    ON documents
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 10)
  `);

  // Index for source filtering
  await db.query(`
    CREATE INDEX IF NOT EXISTS documents_source_idx
    ON documents (source)
  `);

  log.info('Schema initialized');
}

/**
 * Upserts a document with its embedding into the vector store.
 */
export async function upsertDocument(doc: DataDocument, embedding: number[]): Promise<void> {
  const db = getPool();

  await db.query(
    `INSERT INTO documents (id, source, content, metadata, embedding)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET
       content = EXCLUDED.content,
       metadata = EXCLUDED.metadata,
       embedding = EXCLUDED.embedding`,
    [doc.id, doc.source, doc.content, JSON.stringify(doc.metadata), `[${embedding.join(',')}]`],
  );
}

/**
 * Semantic search: finds the most similar documents to a query embedding.
 * Supports optional source filtering for targeted retrieval.
 */
export async function searchSimilar(
  queryEmbedding: number[],
  options: {
    limit?: number;
    threshold?: number;
    sources?: DataSource[];
  } = {},
): Promise<SearchResult[]> {
  const { limit = 5, threshold = 0.3, sources } = options;
  const db = getPool();

  let query: string;
  let params: unknown[];

  if (sources && sources.length > 0) {
    query = `
      SELECT id, source, content, metadata,
        1 - (embedding <=> $1::vector) AS score
      FROM documents
      WHERE source = ANY($2)
        AND 1 - (embedding <=> $1::vector) > $3
      ORDER BY embedding <=> $1::vector
      LIMIT $4
    `;
    params = [`[${queryEmbedding.join(',')}]`, sources, threshold, limit];
  } else {
    query = `
      SELECT id, source, content, metadata,
        1 - (embedding <=> $1::vector) AS score
      FROM documents
      WHERE 1 - (embedding <=> $1::vector) > $2
      ORDER BY embedding <=> $1::vector
      LIMIT $3
    `;
    params = [`[${queryEmbedding.join(',')}]`, threshold, limit];
  }

  const result = await db.query(query, params);

  return result.rows.map(
    (row: {
      id: string;
      source: string;
      content: string;
      metadata: Record<string, unknown>;
      score: string;
    }) => ({
      document: {
        id: row.id,
        source: row.source as DataSource,
        content: row.content,
        metadata: row.metadata,
      },
      score: parseFloat(row.score) || 0,
    }),
  );
}

/**
 * Keyword search: finds documents whose tags or content match query terms.
 * Uses PostgreSQL JSONB array containment and text search.
 */
export async function searchByKeywords(
  keywords: string[],
  options: { limit?: number; sources?: DataSource[] } = {},
): Promise<SearchResult[]> {
  if (keywords.length === 0) return [];
  const { limit = 10, sources } = options;
  const db = getPool();

  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIdx = 1;

  // Match any keyword in the JSONB tags array OR in content
  const keywordConditions = keywords.map((kw) => {
    const kwParam = `$${paramIdx++}`;
    params.push(`%${kw}%`);
    return `(content ILIKE ${kwParam} OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(metadata->'tags') t WHERE t ILIKE ${kwParam}))`;
  });
  conditions.push(`(${keywordConditions.join(' OR ')})`);

  if (sources && sources.length > 0) {
    conditions.push(`source = ANY($${paramIdx++})`);
    params.push(sources);
  }

  params.push(limit);

  const result = await db.query(
    `SELECT id, source, content, metadata,
       (${keywords
         .map((_, i) => {
           const kwParam = `$${i + 1}`;
           return `CASE WHEN content ILIKE ${kwParam} THEN 0.15 ELSE 0 END + CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements_text(metadata->'tags') t WHERE t ILIKE ${kwParam}) THEN 0.2 ELSE 0 END`;
         })
         .join(' + ')}) AS keyword_score
     FROM documents
     WHERE ${conditions.join(' AND ')}
     ORDER BY keyword_score DESC
     LIMIT $${paramIdx}`,
    params,
  );

  return result.rows.map(
    (row: {
      id: string;
      source: string;
      content: string;
      metadata: Record<string, unknown>;
      keyword_score: string;
    }) => ({
      document: {
        id: row.id,
        source: row.source as DataSource,
        content: row.content,
        metadata: row.metadata,
      },
      score: parseFloat(row.keyword_score) || 0,
    }),
  );
}

/**
 * Metadata search: fetches documents by source/category with ordering.
 * Used for temporal queries ("most recent", "oldest") where semantic
 * similarity is less relevant than chronological order.
 */
export async function searchByMetadata(options: {
  source?: DataSource;
  category?: string;
  orderBy?: 'newest' | 'oldest';
  limit?: number;
}): Promise<SearchResult[]> {
  const { source, category, orderBy = 'newest', limit = 3 } = options;
  const db = getPool();

  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIdx = 1;

  if (source) {
    conditions.push(`source = $${paramIdx++}`);
    params.push(source);
  }
  if (category) {
    conditions.push(`metadata->>'category' = $${paramIdx++}`);
    params.push(category);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const order = orderBy === 'newest' ? 'DESC' : 'ASC';

  params.push(limit);

  const result = await db.query(
    `SELECT id, source, content, metadata
     FROM documents
     ${where}
     ORDER BY metadata->>'timestamp' ${order} NULLS LAST
     LIMIT $${paramIdx}`,
    params,
  );

  return result.rows.map(
    (row: { id: string; source: string; content: string; metadata: Record<string, unknown> }) => ({
      document: {
        id: row.id,
        source: row.source as DataSource,
        content: row.content,
        metadata: row.metadata,
      },
      score: 1.0, // Metadata matches are high-confidence
    }),
  );
}

/**
 * Clears all documents from a specific source.
 * Useful when re-seeding data.
 */
export async function clearSource(source: DataSource): Promise<number> {
  const db = getPool();
  const result = await db.query('DELETE FROM documents WHERE source = $1', [source]);
  return result.rowCount ?? 0;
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

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
