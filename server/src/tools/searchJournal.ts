import { z } from 'zod';
import { toolRegistry } from './registry.js';
import {
  fetchJournalStats,
  fetchJournalEntries,
  formatJournalStats,
  formatEntryTime,
  formatWeather,
} from '../data/journal.js';
import { getErrorMessage } from '../utils/errors.js';
import type { ToolDefinition } from '../types/index.js';

const searchJournalSchema = z.object({}).strict();

const searchJournalStats: ToolDefinition<typeof searchJournalSchema> = {
  name: 'searchJournal',
  description: [
    "Fetch all of Ashna's aggregated journaling statistics.",
    'Returns everything: entry counts, streaks, mood distribution, favorite time/day,',
    'music stats, weather patterns, location, last/first entry dates.',
    'For specific entries on a date (mood/weather/song), use getJournalEntry instead.',
  ].join(' '),
  inputSchema: searchJournalSchema,
  execute: async (_args, { signal }) => {
    try {
      const stats = await fetchJournalStats(signal);
      if (!stats) {
        return {
          success: true,
          data: { message: 'No journal entries have been published yet.' },
          source: 'journal',
        };
      }
      const timeRange = `Aggregate stats over ${stats.activity.totalEntries} entries from ${stats.activity.firstEntryDate?.slice(0, 10) || 'unknown'} to ${stats.activity.lastEntryDate?.slice(0, 10) || 'unknown'}`;

      return {
        success: true,
        data: { timeRange, summary: formatJournalStats(stats) },
        source: 'journal',
      };
    } catch (err) {
      return { success: false, data: null, source: 'journal', error: getErrorMessage(err) };
    }
  },
};

const getJournalEntrySchema = z
  .object({
    year: z.number().int().min(2000).max(2100).describe('Year (e.g., 2026). Required.'),
    month: z
      .number()
      .int()
      .min(1)
      .max(12)
      .optional()
      .describe('Month (1-12). Optional — omit to get all entries for the year.'),
    day: z
      .number()
      .int()
      .min(1)
      .max(31)
      .optional()
      .describe('Day (1-31). Optional — omit to get all entries for the month.'),
  })
  .strict()
  .refine((d) => d.day === undefined || d.month !== undefined, {
    path: ['month'],
    message: 'required when day is given',
  });

const getJournalEntry: ToolDefinition<typeof getJournalEntrySchema> = {
  name: 'getJournalEntry',
  description: [
    'Fetch journal entry metadata for a specific date.',
    'Returns mood, weather (temperature, description, location),',
    'song (name, artist, album), and reflection prompt for entries on that date.',
    'Does NOT return actual journal text content.',
    "Use this when asked about a specific day's journal — mood, weather, song, time, location.",
    'To find the most recent entry date, first call searchJournal to get lastEntryDate,',
    'then call this tool with that date.',
  ].join(' '),
  inputSchema: getJournalEntrySchema,
  execute: async ({ year, month, day }, { signal, timezone }) => {
    try {
      const result = await fetchJournalEntries({ year, month, day }, signal);

      if (result.count === 0) {
        return {
          success: true,
          data: {
            message: `No journal entries found for ${[year, month, day].filter(Boolean).join('-')}.`,
            entries: [],
          },
          source: 'journal',
        };
      }

      return {
        success: true,
        data: {
          count: result.count,
          entries: result.entries.map((e) => ({
            date: e.date,
            time: formatEntryTime(e, timezone),
            mood: e.mood,
            weather: formatWeather(e.weather),
            song: e.track ? `"${e.track.name}" by ${e.track.artist} (${e.track.album})` : null,
            reflection: e.reflection
              ? { question: e.reflection.question, answered: e.reflection.hasAnswer }
              : null,
          })),
        },
        source: 'journal',
      };
    } catch (err) {
      return { success: false, data: null, source: 'journal', error: getErrorMessage(err) };
    }
  },
};

export function registerJournalTools(): void {
  toolRegistry.register(searchJournalStats);
  toolRegistry.register(getJournalEntry);
}
