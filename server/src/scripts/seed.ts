import { getResumeDocuments } from '../data/resume.js';
import { getNewsletterDocuments } from '../data/newsletter.js';
import { getKnowledgeDocuments } from '../data/knowledge.js';
import { embedBatch } from '../rag/embeddings.js';
import {
  initVectorStore,
  upsertDocument,
  clearSource,
  getDocumentCounts,
} from '../rag/vectorStore.js';
import { closePool } from '../db/pool.js';
import { createLogger } from '../utils/logger.js';
import type { DataDocument, DataSource } from '../types/index.js';

const log = createLogger('seed');

async function seedSource(
  name: string,
  source: DataSource,
  getDocs: () => DataDocument[] | Promise<DataDocument[]>,
) {
  log.info('Seeding source', { name });

  const docs = await getDocs();
  if (docs.length === 0) {
    log.info('Skipping source — no documents', { name });
    return;
  }

  const cleared = await clearSource(source);
  log.info('Cleared existing documents', { name, cleared });

  log.info('Generating embeddings', { name, count: docs.length });
  const texts = docs.map((d) => d.content);
  const embeddings = await embedBatch(texts);

  log.info('Upserting documents', { name, count: docs.length });
  for (let i = 0; i < docs.length; i++) {
    await upsertDocument(docs[i], embeddings[i]);
  }

  log.info('Source done', { name });
}

async function seed() {
  log.info('Starting full seed');
  await initVectorStore();

  await seedSource('Resume', 'resume', getResumeDocuments);
  await seedSource('Newsletter', 'newsletter', getNewsletterDocuments);
  await seedSource('Knowledge Base', 'general', getKnowledgeDocuments);

  const counts = await getDocumentCounts();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  log.info('Seed complete', { counts, total });

  await closePool();
}

seed().catch((err) => {
  log.error('Seed failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
