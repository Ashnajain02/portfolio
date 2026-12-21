import { env } from '../config/env.js';
import { CACHE_TTL_SHORT } from '../config/constants.js';
import { fetchWithTimeout } from '../utils/http.js';
import { isValidTimeZone } from '../utils/time.js';

/**
 * Raw response type from the Eternal Entries journal stats API.
 * Only aggregated statistics — never raw entry content.
 *
 * Mirrors `computeStats` in the Echo repo (supabase/functions/_shared/stats.ts).
 * Anything typed `| null` really is null there: e.g. there is no most frequent
 * mood this month until the month's first entry.
 */
export interface JournalStats {
  streaks: {
    current: number;
    longest: number;
  };
  activity: {
    totalEntries: number;
    lastEntryDate: string;
    firstEntryDate: string;
    entriesThisWeek: number;
    entriesThisMonth: number;
    entriesThisYear: number;
    avgEntriesPerWeek: number;
    totalDaysJournaled: number;
  };
  timePatterns: {
    favoriteHour: { hour: string; count: number } | null;
    favoriteDay: { day: string; count: number } | null;
    dayDistribution: Array<{ day: string; entries: number }>;
  };
  mood: {
    current: string | null;
    mostFrequent: { mood: string; count: number } | null;
    mostFrequentThisMonth: { mood: string; count: number } | null;
    distribution: Record<string, number>;
  };
  music: {
    recentSong: {
      name: string;
      artist: string;
      album: string;
      albumArt: string;
    } | null;
    topArtist: { artist: string; count: number } | null;
    entriesWithSongs: number;
    entriesWithoutSongs: number;
    uniqueArtists: number;
  };
  weather: {
    mostCommonCondition: { condition: string; count: number } | null;
    averageTemperatureCelsius: number | null;
    mostCommonLocation: { location: string; count: number } | null;
  };
  writing: {
    /** Null since entries became encrypted: their words can't be counted. */
    totalWords: number | null;
    avgWordCount: number | null;
    entriesWithReflections: number;
  };
  habits: Record<string, unknown> | null;
}

// ============================================================
// Journal entry types (from /journal-info endpoint)
// ============================================================
export interface JournalEntry {
  id: string;
  timestamp: string;
  /** Where the entry was written. Null on entries from before Echo recorded it. */
  timezone?: string | null;
  /** Local calendar date where the entry was written. */
  date: string;
  mood: string;
  weather: {
    temperature: number | null;
    description: string;
    icon: string | null;
    location: string | null;
  } | null;
  track: {
    name: string;
    artist: string;
    album: string;
    albumArt: string;
  } | null;
  reflection: {
    question: string;
    hasAnswer: boolean;
  } | null;
}

export interface JournalInfoResponse {
  entries: JournalEntry[];
  count: number;
}

let cachedStats: { data: JournalStats; fetchedAt: number } | null = null;

/**
 * Fetches journal stats from the Eternal Entries API.
 * Caches results for 5 minutes to avoid hammering the endpoint.
 * Returns null when nothing has been published yet.
 */
export async function fetchJournalStats(signal?: AbortSignal): Promise<JournalStats | null> {
  if (!env.JOURNAL_API_URL || !env.JOURNAL_API_KEY) {
    throw new Error('Journal API not configured');
  }

  // Return cached data if fresh
  if (cachedStats && Date.now() - cachedStats.fetchedAt < CACHE_TTL_SHORT) {
    return cachedStats.data;
  }

  const response = await fetchWithTimeout(env.JOURNAL_API_URL, {
    signal,
    headers: {
      Authorization: `Bearer ${env.JOURNAL_API_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Journal API returned ${response.status}: ${response.statusText}`);
  }

  // With no entries the API answers { totalEntries: 0, message } instead.
  const data = (await response.json()) as JournalStats | { totalEntries: 0 };
  if (!('activity' in data)) return null;
  cachedStats = { data, fetchedAt: Date.now() };
  return data;
}

function getJournalInfoBase(): string {
  if (!env.JOURNAL_API_URL.includes('journal-stats')) {
    throw new Error('JOURNAL_API_URL must point to the journal-stats endpoint');
  }
  return env.JOURNAL_API_URL.replace('journal-stats', 'journal-info');
}

/**
 * Fetches journal entry metadata for a specific date (or year/month).
 * Returns mood, weather, song, reflection — but never entry content.
 */
export async function fetchJournalEntries(
  params: { year: number; month?: number; day?: number },
  signal?: AbortSignal,
): Promise<JournalInfoResponse> {
  if (!env.JOURNAL_API_KEY) {
    throw new Error('Journal API not configured');
  }

  const searchParams = new URLSearchParams();
  searchParams.set('year', String(params.year));
  if (params.month) searchParams.set('month', String(params.month));
  if (params.day) searchParams.set('day', String(params.day));

  const url = `${getJournalInfoBase()}?${searchParams.toString()}`;
  const response = await fetchWithTimeout(url, {
    signal,
    headers: { Authorization: `Bearer ${env.JOURNAL_API_KEY}` },
  });

  if (!response.ok) {
    throw new Error(`Journal info API returned ${response.status}: ${response.statusText}`);
  }

  return (await response.json()) as JournalInfoResponse;
}

/**
 * When the entry was written, in the timezone it was written in. Older entries
 * have no timezone; for those, use the visitor's, and always say which it is.
 */
export function formatEntryTime(entry: JournalEntry, fallbackTimeZone = 'UTC'): string {
  const timeZone =
    entry.timezone && isValidTimeZone(entry.timezone) ? entry.timezone : fallbackTimeZone;
  const time = new Date(entry.timestamp).toLocaleTimeString('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${time} (${timeZone})`;
}

/** "snow, 3°C in Boston", leaving out whatever wasn't recorded. */
export function formatWeather(weather: JournalEntry['weather']): string | null {
  if (!weather) return null;
  const temperature = weather.temperature === null ? '' : `, ${weather.temperature}°C`;
  const location = weather.location ? ` in ${weather.location}` : '';
  return `${weather.description}${temperature}${location}`;
}

/**
 * Formats journal stats into a human-readable summary
 * that the LLM can use to answer questions.
 */
export function formatJournalStats(stats: JournalStats): string {
  const { activity, streaks, timePatterns, mood, music, weather, writing } = stats;
  const none = 'none yet';
  const moods = Object.entries(mood.distribution)
    .sort(([, a], [, b]) => b - a)
    .map(([name, count]) => `${name}(${count})`)
    .join(', ');

  // Structured key-value format — easier for LLM to scan and extract specific values
  return [
    `ACTIVITY: ${activity.totalEntries} total entries | ${activity.totalDaysJournaled} days journaled | avg ${activity.avgEntriesPerWeek}/week`,
    `THIS PERIOD: ${activity.entriesThisWeek} this week | ${activity.entriesThisMonth} this month | ${activity.entriesThisYear} this year`,
    `LAST ENTRY (UTC): ${activity.lastEntryDate} | FIRST ENTRY (UTC): ${activity.firstEntryDate}`,
    `STREAKS: current ${streaks.current} days | longest ${streaks.longest} days`,
    `TIME PATTERNS: favorite hour ${timePatterns.favoriteHour ? `${timePatterns.favoriteHour.hour} (${timePatterns.favoriteHour.count}x)` : none} | favorite day ${timePatterns.favoriteDay ? `${timePatterns.favoriteDay.day} (${timePatterns.favoriteDay.count}x)` : none}`,
    `MOOD: most recent=${mood.current ?? none} | most frequent=${mood.mostFrequent ? `${mood.mostFrequent.mood}(${mood.mostFrequent.count}x)` : none} | this month=${mood.mostFrequentThisMonth?.mood ?? none}`,
    `MOOD DISTRIBUTION: ${moods || none}`,
    `MUSIC: ${music.recentSong ? `recent="${music.recentSong.name}" by ${music.recentSong.artist}` : 'no recent song'} | top artist=${music.topArtist ? `${music.topArtist.artist}(${music.topArtist.count}x)` : none} | ${music.entriesWithSongs} entries with songs | ${music.uniqueArtists} artists`,
    `WEATHER: most common=${weather.mostCommonCondition ? `${weather.mostCommonCondition.condition}(${weather.mostCommonCondition.count}x)` : none} | avg temp=${weather.averageTemperatureCelsius === null ? 'unknown' : `${weather.averageTemperatureCelsius}°C`}`,
    `LOCATION: most common=${weather.mostCommonLocation ? `${weather.mostCommonLocation.location} (${weather.mostCommonLocation.count} entries)` : none}`,
    `WRITING: ${writing.totalWords === null ? 'word counts not available (entries are encrypted)' : `${writing.totalWords} words total | avg ${writing.avgWordCount}/entry`} | ${writing.entriesWithReflections} with reflections`,
    `NOTE: For per-entry details (mood/weather/song on a specific date), use getJournalEntry. It goes by the local date where the entry was written, which can be a day before the UTC date above.`,
  ].join('\n');
}
