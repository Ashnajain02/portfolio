import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchReadme, fetchRecentCommits } from './github.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe('GitHub repo access', () => {
  it.each(['../other/repo', 'a/b', '..', 'repo?x=1', ''])('refuses "%s"', async (repo) => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchRecentCommits(repo)).rejects.toThrow(/not a valid/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses private repos', async () => {
    const fetchMock = vi.fn(async () => json({ private: true }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchReadme('secret')).rejects.toThrow(/No public repository/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tells a missing README apart from a failed request', async () => {
    const stub = (status: number) =>
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) =>
          url.endsWith('/readme') ? json({}, status) : json({ private: false }),
        ),
      );
    stub(404);
    await expect(fetchReadme('no-readme')).resolves.toBeNull();
    stub(500);
    await expect(fetchReadme('broken')).rejects.toThrow(/500/);
  });
});
