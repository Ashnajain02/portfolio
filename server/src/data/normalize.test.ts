import { describe, it, expect } from 'vitest';
import { createDocument, chunkText, extractKeywords } from './normalize.js';

describe('chunkText', () => {
  it('returns the input untouched when shorter than maxChunkSize', () => {
    const short = 'A short paragraph.';
    expect(chunkText(short, 1000)).toEqual([short]);
  });

  it('returns the input untouched when the splitter cannot find sentence breaks', () => {
    const single = 'a'.repeat(1500);
    // No sentence boundaries → splitter returns one chunk regardless of size.
    expect(chunkText(single)).toEqual([single]);
  });

  it('splits at sentence boundaries when over the size limit', () => {
    const text =
      'First sentence here. Second sentence here. Third sentence here. ' +
      'Fourth sentence here. Fifth sentence here.';
    const chunks = chunkText(text, 40);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      // Each chunk should not wildly exceed the size limit — sentences are
      // small enough that one-at-a-time stays close to budget.
      expect(c.length).toBeLessThan(120);
    }
  });

  it('overlaps chunks by the configured number of sentences', () => {
    const text =
      'Sentence A here. Sentence B here. Sentence C here. ' +
      'Sentence D here. Sentence E here. Sentence F here.';
    const chunks = chunkText(text, 40, 1);
    // The last sentence of chunk N should appear in chunk N+1.
    for (let i = 0; i < chunks.length - 1; i++) {
      const lastSentenceOfThis = chunks[i].split(/(?<=[.!?])\s+/).pop();
      expect(chunks[i + 1]).toContain(lastSentenceOfThis!);
    }
  });
});

describe('chunkText edge cases', () => {
  it('does not end with a chunk that only repeats the last sentence', () => {
    const text = 'Sentence A here. Sentence B here. Sentence C here. Sentence D here.';
    const chunks = chunkText(text, 40);
    expect(chunks.at(-2)).not.toContain(chunks.at(-1));
  });

  it('does not split after abbreviations and initials', () => {
    expect(chunkText('I met Dr. Smith at the U.S. Embassy today.', 10)).toHaveLength(1);
  });
});

describe('extractKeywords', () => {
  it('returns the most frequent non-stopword terms', () => {
    const text = 'react react react vite redux redux state state hooks';
    const result = extractKeywords(text);
    expect(result[0]).toBe('react');
    expect(result).toContain('redux');
    expect(result).toContain('state');
  });

  it('strips punctuation and lowercases', () => {
    const result = extractKeywords('Hello, WORLD! HELLO, world.');
    expect(result).toContain('hello');
    expect(result).toContain('world');
    expect(result).not.toContain('Hello,');
  });

  it('drops short tokens and stopwords', () => {
    const result = extractKeywords('a the of the for is to be react');
    // Only "react" qualifies (everything else is a stopword or under 3 chars).
    expect(result).toEqual(['react']);
  });

  it('respects the maxKeywords limit', () => {
    const text = 'apple banana cherry date elderberry fig grape honey indigo jasmine kiwi lemon';
    expect(extractKeywords(text, 4).length).toBe(4);
  });
});

describe('createDocument', () => {
  it('produces stable IDs for identical (source, sourceRef, content)', () => {
    const a = createDocument('resume', 'Hello world', { sourceRef: 'Resume > Profile' });
    const b = createDocument('resume', 'Hello world', { sourceRef: 'Resume > Profile' });
    expect(a.id).toBe(b.id);
  });

  it('produces different IDs when content differs', () => {
    const a = createDocument('resume', 'A', { sourceRef: 'r' });
    const b = createDocument('resume', 'B', { sourceRef: 'r' });
    expect(a.id).not.toBe(b.id);
  });

  it('produces different IDs when source differs', () => {
    const a = createDocument('resume', 'X', { sourceRef: 'ref' });
    const b = createDocument('newsletter', 'X', { sourceRef: 'ref' });
    expect(a.id).not.toBe(b.id);
  });

  it('trims content', () => {
    const doc = createDocument('general', '   padded   ');
    expect(doc.content).toBe('padded');
  });

  it('does not fabricate a timestamp when none is provided', () => {
    const doc = createDocument('general', 'no timestamp here');
    expect(doc.metadata.timestamp).toBeUndefined();
  });

  it('preserves a caller-provided ISO timestamp', () => {
    const ts = '2026-03-15T10:00:00Z';
    const doc = createDocument('newsletter', 'x', { timestamp: ts });
    expect(doc.metadata.timestamp).toBe(ts);
  });
});
