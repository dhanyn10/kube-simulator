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

/** Hour labels from 00:00 through 23:00. */
export const HOURS_OF_DAY = Array.from({ length: HOURS_IN_DAY }, (_, i) => `${String(i).padStart(2, '0')}:00`);

/**
 * Resolves padding options from uniform number or ChartPadding object.
 */
export function resolvePadding(
  padLeftOrPadding?: number | ChartPadding,
  restArgs: number[] = []
): { padLeft: number; padRight: number; padTop: number; padBottom: number } {
  if (typeof padLeftOrPadding === 'object' && padLeftOrPadding !== null) {
    return {
      padLeft: padLeftOrPadding.padLeft ?? 0,
      padRight: padLeftOrPadding.padRight ?? 0,
      padTop: padLeftOrPadding.padTop ?? 0,
      padBottom: padLeftOrPadding.padBottom ?? 0
    };
  }
  return {
    padLeft: typeof padLeftOrPadding === 'number' ? padLeftOrPadding : 0,
    padRight: restArgs[0] ?? 0,
    padTop: restArgs[1] ?? 0,
    padBottom: restArgs[2] ?? 0
  };
}

/**
 * Formats minute index (0..1439) as HH:MM time string.
 */
export function formatMinuteToHHMM(minuteIndex: number): string {
  const safeMin = ((Math.floor(minuteIndex) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hh = String(Math.floor(safeMin / 60)).padStart(2, '0');
  const mm = String(safeMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Evaluates whether a profile's hourly map contains sub-hourly custom keys (e.g. '00:10', '00:30').
 */
export function hasSubHourlyKeys(hourly: Record<string, number> = {}): boolean {
  return Object.keys(hourly).some((k) => {
    const parts = k.split(':');
    return parts.length === 2 && Number(parts[1]) !== 0;
  });
}

/**
 * Detects the finest interval granularity (10m, 30m, or 60m) present in a profile's hourly/sub-hourly map keys.
 */
export function detectProfileInterval(hourly: Record<string, number> = {}): number {
  let finest = 60;
  for (const k of Object.keys(hourly)) {
    const parts = k.split(':');
    if (parts.length === 2) {
      const minutes = Number(parts[1]);
      if (Number.isNaN(minutes)) continue;
      if (minutes % 10 === 0 && minutes % 30 !== 0 && minutes !== 0) {
        finest = Math.min(finest, 10);
      } else if (minutes % 30 === 0 && minutes !== 0) {
        finest = Math.min(finest, 30);
      }
    }
  }
  return finest;
}
