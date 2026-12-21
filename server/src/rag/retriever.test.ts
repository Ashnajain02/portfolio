import { describe, it, expect } from 'vitest';
import {
  extractQueryTerms,
  detectTemporalIntent,
  detectSourceHint,
  isFollowUp,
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
    expect(extractQueryTerms('What is the latest commit?')).toEqual(['latest', 'commit']);
  });

  it('drops tokens of length ≤ 2', () => {
    expect(extractQueryTerms('AI is so good')).toEqual(['good']);
  });

  it('returns empty when query is only stopwords', () => {
    expect(extractQueryTerms('how is the')).toEqual([]);
  });
});

describe('extractQueryTerms punctuation', () => {
  it('strips it around words but keeps it inside them', () => {
    expect(extractQueryTerms('Divvy? "Node.js", TJX!')).toEqual(['divvy', 'node.js', 'tjx']);
  });

  it('drops repeats and caps the number of terms', () => {
    expect(extractQueryTerms('echo echo')).toEqual(['echo']);
    const long = Array.from({ length: 50 }, (_, i) => `word${i}`).join(' ');
    expect(extractQueryTerms(long).length).toBeLessThanOrEqual(12);
  });
});

describe('isFollowUp', () => {
  it.each(['tell me more', 'what about Twix?', 'why did you build it?', 'and the one before?'])(
    'recognises "%s"',
    (query) => expect(isFollowUp(query)).toBe(true),
  );

  it.each(['tell me about Echo', 'what programming languages do you know?'])(
    'leaves "%s" alone',
    (query) => expect(isFollowUp(query)).toBe(false),
  );
});

describe('detectTemporalIntent', () => {
  it.each(['what is your current job?', 'what was your first job?', 'latest project?'])(
    'ignores "%s": only newsletters have dates',
    (query) => expect(detectTemporalIntent(query)).toBeNull(),
  );

  it('detects the oldest newsletter', () => {
    expect(detectTemporalIntent('what was your first article?')).toMatchObject({ order: 'oldest' });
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

  it.each(['how does this website work?', 'tell me about the internet', 'what is ashna jain like'])(
    'finds nothing in "%s"',
    (query) => expect(detectSourceHint(query)).toBeUndefined(),
  );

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

  it('gives the last place to another source when the top is single-source', () => {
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

  it('leaves the ranking alone when the top is already mixed', () => {
    const results = ['resume', 'newsletter', 'resume', 'general'].map((source, i) =>
      makeResult(`d${i}`, source as SearchResult['document']['source']),
    );
    expect(ensureSourceDiversity(results, 3).map((r) => r.document.id)).toEqual(['d0', 'd1', 'd2']);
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
