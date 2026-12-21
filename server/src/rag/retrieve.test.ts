import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource, SearchResult } from '../types/index.js';

const mocks = vi.hoisted(() => ({
  embedText: vi.fn(),
  searchSimilar: vi.fn(),
  searchByKeywords: vi.fn(),
  searchByMetadata: vi.fn(),
}));
vi.mock('./embeddings.js', () => ({ embedText: mocks.embedText }));
vi.mock('./vectorStore.js', () => ({
  searchSimilar: mocks.searchSimilar,
  searchByKeywords: mocks.searchByKeywords,
  searchByMetadata: mocks.searchByMetadata,
}));
const { retrieve } = await import('./retriever.js');

const doc = (id: string, source: DataSource = 'newsletter'): SearchResult => ({
  document: { id, source, content: id, metadata: {} },
  score: 1,
});
const ids = (results: SearchResult[]) => results.map((r) => r.document.id);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.embedText.mockResolvedValue([1]);
  mocks.searchSimilar.mockResolvedValue([]);
  mocks.searchByKeywords.mockResolvedValue([]);
});

describe('retrieve', () => {
  it('puts the newest newsletter first even if older ones match better', async () => {
    const older = ['old1', 'old2', 'old3', 'old4', 'old5'].map((id) => doc(id));
    mocks.searchSimilar.mockResolvedValue([...older, doc('other', 'general')]);
    mocks.searchByKeywords.mockResolvedValue(older);
    mocks.searchByMetadata.mockResolvedValue([doc('newest'), older[0], older[1]]);

    const results = ids(await retrieve('what is your latest newsletter?'));
    expect(results[0]).toBe('newest');
    expect(results).not.toContain('other');
  });

  it('does not search by date for other questions', async () => {
    await retrieve('what is your current job?');
    expect(mocks.searchByMetadata).not.toHaveBeenCalled();
  });

  it('searches a follow-up together with the message before it', async () => {
    const previousMessage = 'tell me about Twix';
    await retrieve('why did you build it?', { previousMessage });
    expect(mocks.embedText.mock.lastCall![0]).toContain('Twix');
    await retrieve('tell me about Echo', { previousMessage });
    expect(mocks.embedText.mock.lastCall![0]).not.toContain('Twix');
  });

  it('falls back to keywords when the query cannot be embedded', async () => {
    mocks.embedText.mockRejectedValue(new Error('down'));
    mocks.searchByKeywords.mockResolvedValue([doc('k')]);
    expect(ids(await retrieve('tell me about Echo'))).toEqual(['k']);
    expect(mocks.searchSimilar).not.toHaveBeenCalled();
  });
});
