import { env } from '../config/env.js';
import { fetchWithTimeout } from '../utils/http.js';
import { GITHUB_USERNAME, CACHE_TTL_MEDIUM, MAX_CACHE_ENTRIES } from '../config/constants.js';

const MAX_REPOS = 20;
const GITHUB_API = 'https://api.github.com';

interface GitHubRepo {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics: string[];
  created_at: string;
  updated_at: string;
  pushed_at: string;
  fork: boolean;
  private: boolean;
  size: number;
}

interface GitHubCommit {
  sha: string;
  commit: {
    message: string;
    author: { name: string; date: string };
  };
  html_url: string;
}

interface GitHubProfile {
  login: string;
  name: string | null;
  bio: string | null;
  public_repos: number;
  public_gists: number;
  followers: number;
  following: number;
  created_at: string;
  html_url: string;
}

function getHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'aj-portfolio-agent',
  };
  if (env.GITHUB_TOKEN) h.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  return h;
}

// Bounded cache with TTL and max entry limit
const cache = new Map<string, { data: unknown; fetchedAt: number }>();

function evictStaleCache(): void {
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (now - entry.fetchedAt > CACHE_TTL_MEDIUM) {
      cache.delete(key);
    }
  }
  // Hard cap: evict oldest entries if still over limit
  if (cache.size > MAX_CACHE_ENTRIES) {
    const entries = Array.from(cache.entries()).sort((a, b) => a[1].fetchedAt - b[1].fetchedAt);
    const toRemove = entries.slice(0, cache.size - MAX_CACHE_ENTRIES);
    for (const [key] of toRemove) cache.delete(key);
  }
}

class GitHubError extends Error {
  constructor(
    readonly status: number,
    statusText: string,
  ) {
    super(`GitHub API ${status}: ${statusText}`);
  }
}

async function cachedFetch<T>(url: string, signal?: AbortSignal): Promise<T> {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MEDIUM) {
    return cached.data as T;
  }

  const response = await fetchWithTimeout(url, { headers: getHeaders(), signal });
  if (!response.ok) {
    throw new GitHubError(response.status, response.statusText);
  }

  const data = (await response.json()) as T;
  evictStaleCache();
  cache.set(url, { data, fetchedAt: Date.now() });
  return data;
}

async function fetchProfile(signal?: AbortSignal): Promise<GitHubProfile> {
  return cachedFetch<GitHubProfile>(`${GITHUB_API}/users/${GITHUB_USERNAME}`, signal);
}

/** Public, non-fork repos, most recently pushed first. */
export async function fetchRepos(signal?: AbortSignal): Promise<GitHubRepo[]> {
  const repos = await cachedFetch<GitHubRepo[]>(
    `${GITHUB_API}/users/${GITHUB_USERNAME}/repos?sort=pushed&per_page=100`,
    signal,
  );
  return repos.filter((r) => !r.fork && !r.private).slice(0, MAX_REPOS);
}

/**
 * API URL of one of Ashna's public repos. The name comes from the LLM, so it is
 * checked before going into a URL (`../other/repo` would reach other accounts),
 * and private repos are refused even when GITHUB_TOKEN could read them.
 */
async function publicRepoUrl(repo: string, signal?: AbortSignal): Promise<string> {
  if (!/^[\w.-]+$/.test(repo) || /^\.+$/.test(repo)) {
    throw new Error(`"${repo}" is not a valid repository name`);
  }
  const url = `${GITHUB_API}/repos/${GITHUB_USERNAME}/${repo}`;
  const notFound = `No public repository named "${repo}"`;
  try {
    const info = await cachedFetch<GitHubRepo>(url, signal);
    if (info.private) throw new Error(notFound);
  } catch (err) {
    if (err instanceof GitHubError && err.status === 404) throw new Error(notFound);
    throw err;
  }
  return url;
}

/** The repo's README, or null if it has none. Any other failure throws. */
export async function fetchReadme(repo: string, signal?: AbortSignal): Promise<string | null> {
  const repoUrl = await publicRepoUrl(repo, signal);
  try {
    const data = await cachedFetch<{ content: string; encoding: string }>(
      `${repoUrl}/readme`,
      signal,
    );
    return data.encoding === 'base64'
      ? Buffer.from(data.content, 'base64').toString('utf-8')
      : data.content;
  } catch (err) {
    if (err instanceof GitHubError && err.status === 404) return null;
    throw err;
  }
}

export async function fetchRecentCommits(
  repo: string,
  { limit = 10, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<GitHubCommit[]> {
  const repoUrl = await publicRepoUrl(repo, signal);
  return cachedFetch<GitHubCommit[]>(`${repoUrl}/commits?per_page=${limit}`, signal);
}

/**
 * Builds a comprehensive summary of the GitHub profile and repos.
 */
export async function getGitHubSummary(signal?: AbortSignal): Promise<string> {
  const [profile, repos] = await Promise.all([fetchProfile(signal), fetchRepos(signal)]);

  const lines: string[] = [];

  lines.push(
    `GitHub profile: ${profile.login} (${profile.name || 'Ashna Jain'}). ${profile.public_repos} public repos. ${profile.followers} followers.`,
  );

  if (profile.bio) {
    lines.push(`Bio: ${profile.bio}`);
  }

  lines.push(`\nRepositories (sorted by most recently pushed):`);
  for (const repo of repos) {
    const parts = [`- ${repo.name}`];
    if (repo.language) parts.push(`(${repo.language})`);
    if (repo.description) parts.push(`— ${repo.description}`);
    parts.push(`| Last push: ${repo.pushed_at.slice(0, 10)}`);
    if (repo.stargazers_count > 0) parts.push(`| Stars: ${repo.stargazers_count}`);
    lines.push(parts.join(' '));
  }

  const langCounts: Record<string, number> = {};
  for (const repo of repos) {
    if (repo.language) {
      langCounts[repo.language] = (langCounts[repo.language] || 0) + 1;
    }
  }
  const topLangs = Object.entries(langCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([lang, count]) => `${lang} (${count} repos)`)
    .join(', ');
  lines.push(`\nTop languages across repos: ${topLangs}`);

  return lines.join('\n');
}
