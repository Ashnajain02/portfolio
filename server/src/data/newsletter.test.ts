import { describe, it, expect } from 'vitest';
import { isPublished } from './newsletter.js';

type Post = Parameters<typeof isPublished>[0];
const post = (publish_date: number | null) => ({ publish_date }) as Post;

describe('isPublished', () => {
  const now = 1_800_000_000_000;

  it('accepts past posts and rejects scheduled or undated ones', () => {
    expect(isPublished(post(now / 1000 - 60), now)).toBe(true);
    expect(isPublished(post(now / 1000 + 60), now)).toBe(false);
    expect(isPublished(post(null), now)).toBe(false);
  });
});
