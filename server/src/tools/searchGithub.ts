import { z } from 'zod';
import { toolRegistry } from './registry.js';
import { fetchRepos, fetchRecentCommits, fetchReadme, getGitHubSummary } from '../data/github.js';
import { getErrorMessage } from '../utils/errors.js';
import { createLogger } from '../utils/logger.js';
import type { ToolDefinition, ToolResult } from '../types/index.js';

const searchGithubSchema = z
  .object({
    action: z
      .enum(['overview', 'repos', 'commits', 'readme', 'recent_activity'])
      .describe(
        '"overview" = profile + repos. "repos" = repo list. "commits" = commits for a specific repo (requires repo). "readme" = README for a repo. "recent_activity" = recent commits across ALL active repos (no repo needed).',
      ),
    repo: z
      .string()
      .optional()
      .describe('Repository name (required when action is "commits" or "readme").'),
  })
  .strict();

const log = createLogger('searchGithub');

type SearchGithubArgs = z.infer<typeof searchGithubSchema>;

async function handleAction(args: SearchGithubArgs, signal?: AbortSignal): Promise<ToolResult> {
  const { action, repo } = args;

  switch (action) {
    case 'overview': {
      const summary = await getGitHubSummary(signal);
      return { success: true, data: { summary }, source: 'github' };
    }

    case 'repos': {
      const repos = await fetchRepos(signal);
      return {
        success: true,
        source: 'github',
        data: repos.map((r) => ({
          name: r.name,
          language: r.language,
          description: r.description,
          url: r.html_url,
          stars: r.stargazers_count,
          lastPushedAt: r.pushed_at.slice(0, 10),
          topics: r.topics,
        })),
      };
    }

    case 'commits': {
      if (!repo) {
        return {
          success: false,
          data: null,
          source: 'github',
          error:
            'Repo name required for fetching commits. Try action "repos" first to see available repos.',
        };
      }
      const commits = await fetchRecentCommits(repo, { signal });
      const dates = commits.map((c) => c.commit.author.date.slice(0, 10));
      const dateRange = dates.length > 0 ? `${dates[dates.length - 1]} to ${dates[0]}` : 'none';
      return {
        success: true,
        source: 'github',
        data: {
          note: `Last ${commits.length} commits for ${repo} (${dateRange}). This is recent activity only, not all-time.`,
          commits: commits.map((c) => ({
            message: c.commit.message,
            date: c.commit.author.date.slice(0, 10),
          })),
        },
      };
    }

    case 'readme': {
      if (!repo) {
        return {
          success: false,
          data: null,
          source: 'github',
          error: 'Repo name required for fetching README. Try action "repos" first.',
        };
      }
      const readme = await fetchReadme(repo, signal);
      if (!readme) {
        return {
          success: true,
          source: 'github',
          data: { message: `No README found for ${repo}.` },
        };
      }
      const truncated = readme.length > 3000 ? readme.slice(0, 3000) + '\n\n[truncated]' : readme;
      return { success: true, source: 'github', data: { repo, readme: truncated } };
    }

    case 'recent_activity': {
      const repos = await fetchRepos(signal);
      const topRepos = repos.slice(0, 3);
      const allCommits = await Promise.all(
        topRepos.map(async (r) => {
          // One repo failing (an empty one returns 409) shouldn't hide the others.
          try {
            const commits = await fetchRecentCommits(r.name, { limit: 5, signal });
            return commits.map((c) => ({
              repo: r.name,
              message: c.commit.message,
              date: c.commit.author.date.slice(0, 10),
            }));
          } catch (err) {
            log.warn('Could not fetch commits', { repo: r.name, error: getErrorMessage(err) });
            return null;
          }
        }),
      );
      if (allCommits.length > 0 && allCommits.every((c) => c === null)) {
        throw new Error('could not fetch commits for any repo');
      }
      const merged = allCommits
        .flatMap((c) => c ?? [])
        .sort((a, b) => b.date.localeCompare(a.date));
      const dateRange =
        merged.length > 0 ? `${merged[merged.length - 1].date} to ${merged[0].date}` : 'none';
      return {
        success: true,
        source: 'github',
        data: {
          note: `Recent commits across top ${topRepos.length} repos (${dateRange}).`,
          commits: merged,
        },
      };
    }
  }
}

const searchGithub: ToolDefinition<typeof searchGithubSchema> = {
  name: 'searchGithub',
  description: [
    "Search Ashna's GitHub profile, repositories, and recent activity.",
    'Use this for questions about her coding projects, open source work,',
    'programming languages, recent commits, GitHub stats, or repos.',
    'Can fetch profile overview, list repos, recent commits, or README for a specific repo.',
  ].join(' '),
  inputSchema: searchGithubSchema,
  execute: async (args, { signal }) => {
    try {
      return await handleAction(args, signal);
    } catch (err) {
      return {
        success: false,
        data: null,
        source: 'github',
        error: `GitHub API error: ${getErrorMessage(err)}`,
      };
    }
  },
};

export function registerGithubTools(): void {
  toolRegistry.register(searchGithub);
}
