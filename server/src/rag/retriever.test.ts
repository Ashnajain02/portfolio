import { describe, it, expect } from 'vitest';
import {
  extractQueryTerms,
  detectTemporalIntent,
  detectSourceHint,
  reciprocalRankFusion,
  ensureSourceDiversity,
} from './retriever.js';
import type { SearchResult } from '../types/index.js';

function makeResult(id: string, source: SearchResult['document']['source']): SearchResult {
  return {
    document: { id, source, content: id, metadata: {} },
    score: 0,
  };
}

describe('extractQueryTerms', () => {
  it('lowercases and filters stop words', () => {
    expect(extractQueryTerms('What is the latest commit?')).toEqual(['latest', 'commit?']);
  });

  it('drops tokens of length ≤ 2', () => {
    expect(extractQueryTerms('AI is so good')).toEqual(['good']);
  });

  it('returns empty when query is only stopwords', () => {
    expect(extractQueryTerms('how is the')).toEqual([]);
  });
});

describe('detectTemporalIntent', () => {
  it('detects "latest" as newest', () => {
    expect(detectTemporalIntent('what is the latest project?')).toMatchObject({ order: 'newest' });
  });

  it('detects "oldest" as oldest', () => {
    expect(detectTemporalIntent('what was the oldest commit?')).toMatchObject({ order: 'oldest' });
  });

  it('routes newsletter-flavored temporal queries to newsletter source', () => {
    const intent = detectTemporalIntent('what is your latest newsletter?');
    expect(intent).toMatchObject({
      order: 'newest',
      source: 'newsletter',
      category: 'article_summary',
    });
  });

  it('returns null on non-temporal queries', () => {
    expect(detectTemporalIntent('tell me about jainism')).toBeNull();
  });
});

describe('detectSourceHint', () => {
  it('finds resume from work-related terms', () => {
    expect(detectSourceHint('what was your job at TJX?')).toBe('resume');
  });

  it('finds newsletter from "wrote"', () => {
    expect(detectSourceHint('what did you wrote about AI?')).toBe('newsletter');
  });

  it('finds general for personal-knowledge keywords', () => {
    expect(detectSourceHint('tell me about Echo')).toBe('general');
  });

  it('returns undefined when nothing matches', () => {
    expect(detectSourceHint('hello there')).toBeUndefined();
  });
});

describe('reciprocalRankFusion', () => {
  it('returns empty when given empty lists', () => {
    expect(reciprocalRankFusion([])).toEqual([]);
  });

  it('preserves single-list ordering', () => {
    const list = [makeResult('a', 'resume'), makeResult('b', 'resume'), makeResult('c', 'resume')];
    const fused = reciprocalRankFusion([{ results: list, weight: 1 }]);
    expect(fused.map((r) => r.document.id)).toEqual(['a', 'b', 'c']);
  });

  it('boosts documents that appear in multiple lists', () => {
    const semantic = [makeResult('shared', 'resume'), makeResult('semOnly', 'resume')];
    const keyword = [makeResult('keyOnly', 'newsletter'), makeResult('shared', 'resume')];
    const fused = reciprocalRankFusion([
      { results: semantic, weight: 1 },
      { results: keyword, weight: 1 },
    ]);
    expect(fused[0].document.id).toBe('shared');
  });

  it('applies weights — higher-weight signal dominates a tie', () => {
    const listA = [makeResult('a', 'resume'), makeResult('b', 'resume')];
    const listB = [makeResult('b', 'resume'), makeResult('a', 'resume')];
    const fused = reciprocalRankFusion([
      { results: listA, weight: 2.0 },
      { results: listB, weight: 1.0 },
    ]);
    // listA's first item ("a") wins thanks to higher weight on its top rank.
    expect(fused[0].document.id).toBe('a');
  });
});

describe('ensureSourceDiversity', () => {
  it('returns input as-is when fewer than limit', () => {
    const results = [makeResult('a', 'resume'), makeResult('b', 'resume')];
    expect(ensureSourceDiversity(results, 5)).toEqual(results);
  });

  it('round-robins across sources when the top is single-source', () => {
    const results = [
      makeResult('r1', 'resume'),
      makeResult('r2', 'resume'),
      makeResult('r3', 'resume'),
      makeResult('n1', 'newsletter'),
      makeResult('g1', 'general'),
    ];
    const diversified = ensureSourceDiversity(results, 3);
    const sources = diversified.map((r) => r.document.source);
    expect(new Set(sources).size).toBeGreaterThan(1);
  });

  it('falls back to top-scored remaining when only one source exists', () => {
    const results = [
      makeResult('r1', 'resume'),
      makeResult('r2', 'resume'),
      makeResult('r3', 'resume'),
    ];
    expect(ensureSourceDiversity(results, 2).map((r) => r.document.id)).toEqual(['r1', 'r2']);
  });
});
