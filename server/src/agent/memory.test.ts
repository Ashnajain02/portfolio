import { describe, it, expect } from 'vitest';
import { selectContextMessages } from './memory.js';
import type { ChatMessage } from '../types/index.js';

const history = (count: number, length = 5): ChatMessage[] =>
  Array.from({ length: count }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: String(i).padEnd(length, '.'),
    timestamp: i,
  }));

describe('selectContextMessages', () => {
  it('keeps the most recent 20 messages, in order', () => {
    const kept = selectContextMessages(history(30));
    expect(kept.map((m) => m.timestamp)).toEqual(Array.from({ length: 20 }, (_, i) => i + 10));
  });

  it('stays within the size budget but always keeps the last exchange', () => {
    expect(selectContextMessages(history(10, 10_000))).toHaveLength(2);
    expect(selectContextMessages(history(10, 50_000))).toHaveLength(2);
  });
});
