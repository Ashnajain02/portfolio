import { env } from '../config/env.js';
import { GITHUB_USERNAME, CACHE_TTL_MEDIUM, MAX_CACHE_ENTRIES } from '../config/constants.js';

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

async function cachedFetch<T>(url: string): Promise<T> {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MEDIUM) {
    return cached.data as T;
  }

  const response = await fetch(url, { headers: getHeaders() });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${response.statusText}`);
  }

  const data = (await response.json()) as T;
  evictStaleCache();
  cache.set(url, { data, fetchedAt: Date.now() });
  return data;
}

async function fetchProfile(): Promise<GitHubProfile> {
  return cachedFetch<GitHubProfile>(`${GITHUB_API}/users/${GITHUB_USERNAME}`);
}

export async function fetchRepos(limit: number = 20): Promise<GitHubRepo[]> {
  const repos = await cachedFetch<GitHubRepo[]>(
    `${GITHUB_API}/users/${GITHUB_USERNAME}/repos?sort=pushed&per_page=${limit}`,
  );
  return repos.filter((r) => !r.fork);
}

export async function fetchReadme(repo: string): Promise<string | null> {
  try {
    const data = await cachedFetch<{ content: string; encoding: string }>(
      `${GITHUB_API}/repos/${GITHUB_USERNAME}/${repo}/readme`,
    );
    if (data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return data.content;
  } catch {
    return null;
  }
}

export async function fetchRecentCommits(
  repo: string,
  limit: number = 10,
): Promise<GitHubCommit[]> {
  return cachedFetch<GitHubCommit[]>(
    `${GITHUB_API}/repos/${GITHUB_USERNAME}/${repo}/commits?per_page=${limit}`,
  );
}

/**
 * Builds a comprehensive summary of the GitHub profile and repos.
 */
export async function getGitHubSummary(): Promise<string> {
  const [profile, repos] = await Promise.all([fetchProfile(), fetchRepos()]);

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
    parts.push(`| Updated: ${repo.updated_at.slice(0, 10)}`);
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
