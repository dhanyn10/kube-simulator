import type { InternetProfileItem, TimeSeriesPoint } from './kubechartTypes';
import {
  HOURS_IN_DAY,
  MINUTES_IN_DAY,
  PROFILE_SPAN_MINUTES,
  formatMinuteToHHMM,
} from './kubechartCore';

/**
 * Calculates minute-level interpolated point coordinates on a profile chart path.
 */
export function calculateMinutePoint(
  points: { x: number; y: number; val: number; hour: string; minuteIdx?: number }[],
  minuteIndex: number,
  minVal: number,
  maxVal: number,
  chartHeight: number,
  padTop: number
) {
  if (!points || points.length === 0) {
    return { x: 0, y: 0, val: 0, hour: '00:00' };
  }

  const safeMin = ((Math.floor(minuteIndex) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;

  const firstMinIdx = points[0].minuteIdx ?? 0;
  if (safeMin <= firstMinIdx) {
    const pt = points[0];
    const range = Math.max(1, maxVal - minVal);
    const y = padTop + chartHeight - ((pt.val - minVal) / range) * chartHeight;
    return { x: pt.x, y, val: pt.val, hour: formatMinuteToHHMM(safeMin) };
  }

  const lastPt = points.at(-1) || points[0];
  const lastMinIdx = lastPt.minuteIdx ?? PROFILE_SPAN_MINUTES;
  if (safeMin >= lastMinIdx) {
    const range = Math.max(1, maxVal - minVal);
    const y = padTop + chartHeight - ((lastPt.val - minVal) / range) * chartHeight;
    return { x: lastPt.x, y, val: lastPt.val, hour: formatMinuteToHHMM(safeMin) };
  }

  let pt1 = points[0];
  let pt2 = lastPt;

  for (let i = 0; i < points.length - 1; i++) {
    const m1 = points[i].minuteIdx ?? Math.round(i * (PROFILE_SPAN_MINUTES / Math.max(1, points.length - 1)));
    const m2 = points[i + 1].minuteIdx ?? Math.round((i + 1) * (PROFILE_SPAN_MINUTES / Math.max(1, points.length - 1)));
    if (m1 <= safeMin && m2 >= safeMin) {
      pt1 = points[i];
      pt2 = points[i + 1];
      break;
    }
  }

  const m1 = pt1.minuteIdx ?? 0;
  const m2 = pt2.minuteIdx ?? PROFILE_SPAN_MINUTES;
  const span = m2 - m1;
  const frac = span > 0 ? Math.min(1, Math.max(0, (safeMin - m1) / span)) : 0;

  const x = pt1.x + frac * (pt2.x - pt1.x);
  const val = Math.round(pt1.val + frac * (pt2.val - pt1.val));

  const range = Math.max(1, maxVal - minVal);
  const y = padTop + chartHeight - ((val - minVal) / range) * chartHeight;

  return {
    x,
    y,
    val,
    hour: formatMinuteToHHMM(safeMin)
  };
}

/**
 * Linearly interpolates a numeric profile value at a given minute of the day.
 *
 * @param points - Sorted profile data points.
 * @param minute - Target minute of the day (0–1440).
 * @returns Interpolated numeric value.
 */
export function getInterpolatedValueForMinute(
  timeStr: string,
  minuteIdx: number,
  hourly: Record<string, number>,
  existingMinuteKeys: Array<{ minute: number; val: number }>
): number {
  if (hourly[timeStr] !== undefined) {
    return hourly[timeStr];
  }
  if (existingMinuteKeys.length === 0) {
    return 0;
  }

  let prev: { minute: number; val: number } | undefined;
  let next: { minute: number; val: number } | undefined;

  for (const item of existingMinuteKeys) {
    if (item.minute <= minuteIdx && (prev === undefined || item.minute >= prev.minute)) {
      prev = item;
    }
    if (item.minute >= minuteIdx && (next === undefined || item.minute <= next.minute)) {
      next = item;
    }
  }

  if (!prev && !next) {
    return 0;
  }
  if (!prev) {
    return next!.val;
  }
  if (!next) {
    return prev.val;
  }
  if (prev.minute === next.minute) {
    return prev.val;
  }

  const frac = (minuteIdx - prev.minute) / (next.minute - prev.minute);
  return Math.round(prev.val + frac * (next.val - prev.val));
}

/**
 * Resamples and flattens a profile's hourly map down to strictly 24 hourly anchor points ('00:00' through '23:00').
 */
export function resampleProfileHourly(profile: InternetProfileItem): InternetProfileItem {
  const hourly = profile.hourly || {};
  const existingMinuteKeys = Object.keys(hourly)
    .map((k) => {
      const [h, m] = k.split(':').map(Number);
      return { key: k, minute: (h || 0) * 60 + (m || 0), val: hourly[k] };
    })
    .sort((a, b) => a.minute - b.minute);

  const newHourly: Record<string, number> = {};
  for (let i = 0; i < HOURS_IN_DAY; i++) {
    const minuteIdx = i * 60;
    const timeStr = formatMinuteToHHMM(minuteIdx);
    newHourly[timeStr] = getInterpolatedValueForMinute(timeStr, minuteIdx, hourly, existingMinuteKeys);
  }

  return {
    ...profile,
    hourly: newHourly
  };
}

/**
 * Converts an InternetProfileItem or raw hourly map into a generic TimeSeriesPoint array.
 */
export function convertProfileToTimeSeries(
  profile: InternetProfileItem,
  intervalMinutes: number = 60
): TimeSeriesPoint[] {
  const safeInterval = Math.max(1, Math.min(60, intervalMinutes));
  const totalSteps = Math.floor(PROFILE_SPAN_MINUTES / safeInterval);
  const hourly = profile.hourly || profile.daily || {};

  const existingMinuteKeys = Object.keys(hourly)
    .map((k) => {
      const [h, m] = k.split(':').map(Number);
      return { key: k, minute: (h || 0) * 60 + (m || 0), val: hourly[k] };
    })
    .sort((a, b) => a.minute - b.minute);

  // Append 24:00 (1440) endpoint wrapping back to 00:00 for continuous 24h loop
  const minuteKeysWithLoop = [...existingMinuteKeys];
  if (existingMinuteKeys.length > 0 && !existingMinuteKeys.some((k) => k.minute === 1440)) {
    const min0 = existingMinuteKeys.find((k) => k.minute === 0) || existingMinuteKeys[0];
    minuteKeysWithLoop.push({ key: '24:00', minute: 1440, val: min0.val });
  }

  return Array.from({ length: totalSteps + 1 }, (_, i) => {
    const minuteIdx = Math.min(PROFILE_SPAN_MINUTES, i * safeInterval);
    const timeStr = minuteIdx === 1440 ? '24:00' : formatMinuteToHHMM(minuteIdx);
    const value = getInterpolatedValueForMinute(timeStr, minuteIdx, hourly, minuteKeysWithLoop);
    return {
      time: timeStr,
      value,
      label: timeStr === '24:00' ? '00:00' : timeStr
    };
  });
}
