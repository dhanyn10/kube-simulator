import type { ChartPadding } from './kubechartTypes';

/** Selectable profile aggregation intervals in minutes. */
export const PROFILE_INTERVAL_OPTIONS = [{ label: '1 Hour', minutes: 60 }, { label: '30 Minutes', minutes: 30 }, { label: '10 Minutes', minutes: 10 }] as const;

/** Number of minutes in one hour. */
export const MINUTES_PER_HOUR = 60;
/** Number of hours in a day. */
export const HOURS_IN_DAY = 24;
/** Number of minutes in a day (24 * 60). */
export const MINUTES_IN_DAY = HOURS_IN_DAY * MINUTES_PER_HOUR; // 1440
/** Number of hourly buckets used by a full-day profile. */
export const PROFILE_HOURLY_INTERVALS = 24;
/** Total minutes covered by a full-day profile. */
export const PROFILE_SPAN_MINUTES = MINUTES_IN_DAY; // 1440 minutes (00:00 to 24:00)
/** Last anchor minute used when resampling hourly/sub-hourly profile keys. */
export const PROFILE_LAST_ANCHOR_MINUTE = PROFILE_SPAN_MINUTES - MINUTES_PER_HOUR; // 1380 (23:00)

/** Hour labels from 00:00 through 23:00. */
export const HOURS_OF_DAY = Array.from({ length: HOURS_IN_DAY }, (_, i) => `${String(i).padStart(2, '0')}:00`);

const toFiniteNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * Parses an HH:MM profile key into minutes of the day.
 * Returns null for malformed keys or values outside 00:00..24:00.
 */
export function parseMinuteKey(key: string): number | null {
  if (typeof key !== 'string') return null;
  const parts = key.split(':');
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > HOURS_IN_DAY || minutes < 0 || minutes >= MINUTES_PER_HOUR) return null;
  const minute = hours * MINUTES_PER_HOUR + minutes;
  return minute <= PROFILE_SPAN_MINUTES ? minute : null;
}

/** Normalizes a profile aggregation interval to a safe 1..60 minute integer. */
export function normalizeIntervalMinutes(intervalMinutes: number, fallback = 60): number {
  if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) return fallback;
  return Math.max(1, Math.min(60, Math.floor(intervalMinutes)));
}

/**
 * Resolves padding options from uniform number or ChartPadding object.
 */
export function resolvePadding(
  padLeftOrPadding?: number | ChartPadding,
  restArgs: number[] = []
): { padLeft: number; padRight: number; padTop: number; padBottom: number } {
  if (typeof padLeftOrPadding === 'object' && padLeftOrPadding !== null) {
    return {
      padLeft: toFiniteNumber(padLeftOrPadding.padLeft),
      padRight: toFiniteNumber(padLeftOrPadding.padRight),
      padTop: toFiniteNumber(padLeftOrPadding.padTop),
      padBottom: toFiniteNumber(padLeftOrPadding.padBottom)
    };
  }
  return {
    padLeft: toFiniteNumber(padLeftOrPadding),
    padRight: toFiniteNumber(restArgs[0]),
    padTop: toFiniteNumber(restArgs[1]),
    padBottom: toFiniteNumber(restArgs[2])
  };
}

/**
 * Formats minute index (0..1439) as HH:MM time string.
 */
export function formatMinuteToHHMM(minuteIndex: number): string {
  const finiteMinute = toFiniteNumber(minuteIndex);
  const safeMin = ((Math.floor(finiteMinute) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hh = String(Math.floor(safeMin / 60)).padStart(2, '0');
  const mm = String(safeMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Evaluates whether a profile's hourly map contains sub-hourly custom keys (e.g. '00:10', '00:30').
 */
export function hasSubHourlyKeys(hourly: Record<string, number> = {}): boolean {
  return Object.keys(hourly).some((key) => {
    const minute = parseMinuteKey(key);
    return minute !== null && minute % MINUTES_PER_HOUR !== 0;
  });
}

/**
 * Detects the finest interval granularity (10m, 30m, or 60m) present in a profile's hourly/sub-hourly map keys.
 */
export function detectProfileInterval(hourly: Record<string, number> = {}): number {
  let finest = 60;
  for (const key of Object.keys(hourly)) {
    const minuteOfDay = parseMinuteKey(key);
    if (minuteOfDay === null) continue;
    const minutes = minuteOfDay % MINUTES_PER_HOUR;
    if (minutes % 10 === 0 && minutes % 30 !== 0 && minutes !== 0) {
      finest = Math.min(finest, 10);
    } else if (minutes % 30 === 0 && minutes !== 0) {
      finest = Math.min(finest, 30);
    }
  }
  return finest;
}
