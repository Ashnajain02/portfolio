import { getResumeDocuments } from '../data/resume.js';
import { getNewsletterDocuments, isNewsletterConfigured } from '../data/newsletter.js';
import { getKnowledgeDocuments } from '../data/knowledge.js';
import { embedBatch } from '../rag/embeddings.js';
import { initVectorStore, replaceSource, getDocumentCounts } from '../rag/vectorStore.js';
import { closePool } from '../db/pool.js';
import { createLogger } from '../utils/logger.js';
import { getErrorMessage } from '../utils/errors.js';
import type { DataDocument, DataSource } from '../types/index.js';

const log = createLogger('seed');

/**
 * Re-seeds one source. Everything that can fail (fetching, embedding) happens
 * before the old rows are touched, and the swap itself is one transaction, so
 * a failure leaves the previous data in place.
 */
async function seedSource(
  name: string,
  source: DataSource,
  getDocs: () => DataDocument[] | Promise<DataDocument[]>,
): Promise<boolean> {
  try {
    log.info('Seeding source', { name });
    const docs = await getDocs();
    if (docs.length === 0) {
      log.info('Skipping source — no documents', { name });
      return true;
    }

    log.info('Generating embeddings', { name, count: docs.length });
    const embeddings = await embedBatch(docs.map((d) => d.content));

    const removed = await replaceSource(source, docs, embeddings);
    log.info('Source done', { name, removed, added: docs.length });
    return true;
  } catch (err) {
    log.error('Source failed, keeping its existing documents', {
      name,
      error: getErrorMessage(err),
    });
    return false;
  }
}

async function seed(): Promise<boolean> {
  log.info('Starting full seed');
  await initVectorStore();

  const results = [await seedSource('Resume', 'resume', getResumeDocuments)];
  if (isNewsletterConfigured()) {
    results.push(await seedSource('Newsletter', 'newsletter', getNewsletterDocuments));
  } else {
    log.warn('Skipping newsletter — BEEHIIV_API_KEY and BEEHIIV_PUBLICATION_ID are not set');
  }
  results.push(await seedSource('Knowledge Base', 'general', getKnowledgeDocuments));

  const counts = await getDocumentCounts();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  log.info('Seed finished', { counts, total });
  return results.every(Boolean);
}

seed()
  .then((ok) => {
    if (!ok) process.exitCode = 1;
  })
  .catch((err) => {
    log.error('Seed failed', { error: getErrorMessage(err) });
    process.exitCode = 1;
  })
  .finally(closePool);
