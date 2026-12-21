import { describe, it, expect } from 'vitest';
import { formatEntryTime, formatJournalStats, formatWeather } from './journal.js';
import type { JournalEntry, JournalStats } from './journal.js';

const entry: JournalEntry = {
  id: '1',
  timestamp: '2026-12-20T02:30:00Z',
  timezone: 'America/New_York',
  date: '2026-12-19',
  mood: 'calm',
  weather: null,
  track: null,
  reflection: null,
};

describe('formatEntryTime', () => {
  it('uses the timezone the entry was written in', () => {
    expect(formatEntryTime(entry, 'Asia/Tokyo')).toBe('9:30 PM (America/New_York)');
  });

  it("falls back to the visitor's timezone, then UTC", () => {
    const old = { ...entry, timezone: null };
    expect(formatEntryTime(old, 'America/Los_Angeles')).toBe('6:30 PM (America/Los_Angeles)');
    expect(formatEntryTime(old)).toBe('2:30 AM (UTC)');
  });
});

describe('formatWeather', () => {
  it('leaves out what was not recorded', () => {
    const weather = { temperature: null, description: 'snow', icon: null, location: null };
    expect(formatWeather(weather)).toBe('snow');
    expect(formatWeather({ ...weather, temperature: 0, location: 'Boston' })).toBe(
      'snow, 0°C in Boston',
    );
  });
});

describe('formatJournalStats', () => {
  it('handles everything the API can return as null', () => {
    const stats: JournalStats = {
      streaks: { current: 0, longest: 1 },
      activity: {
        totalEntries: 1,
        lastEntryDate: '2026-11-29T15:00:00Z',
        firstEntryDate: '2026-11-29T15:00:00Z',
        entriesThisWeek: 0,
        entriesThisMonth: 0,
        entriesThisYear: 1,
        avgEntriesPerWeek: 1,
        totalDaysJournaled: 1,
      },
      timePatterns: { favoriteHour: null, favoriteDay: null, dayDistribution: [] },
      mood: { current: null, mostFrequent: null, mostFrequentThisMonth: null, distribution: {} },
      music: {
        recentSong: null,
        topArtist: null,
        entriesWithSongs: 0,
        entriesWithoutSongs: 1,
        uniqueArtists: 0,
      },
      weather: {
        mostCommonCondition: null,
        averageTemperatureCelsius: null,
        mostCommonLocation: null,
      },
      writing: { totalWords: null, avgWordCount: null, entriesWithReflections: 0 },
      habits: null,
    };
    const text = formatJournalStats(stats);
    expect(text).toContain('0 this month');
    expect(text).not.toMatch(/null|undefined/);
  });
});
