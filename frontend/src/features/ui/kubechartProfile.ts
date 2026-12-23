import type { InternetProfileItem, TimeSeriesPoint } from './kubechartTypes';
import {
  MINUTES_IN_DAY,
  PROFILE_SPAN_MINUTES,
  formatMinuteToHHMM,
} from './kubechartCore';

/** Sorted minute anchor parsed from a profile hourly/daily map. */
export interface ProfileMinuteAnchor {
  minute: number;
  val: number;
}

/**
 * Parses a profile's HH:MM value map into sorted, finite minute anchors.
 * Optionally appends the 24:00 loop endpoint that wraps back to the 00:00 value.
 */
export function parseProfileMinuteAnchors(
  hourly: Record<string, number> = {},
  includeLoop = false
): ProfileMinuteAnchor[] {
  const anchors = Object.keys(hourly)
    .map((key) => {
      const [h, m] = key.split(':').map(Number);
      return { minute: (h || 0) * 60 + (m || 0), val: Number(hourly[key]) };
    })
    .filter((anchor) => Number.isFinite(anchor.minute) && Number.isFinite(anchor.val))
    .sort((a, b) => a.minute - b.minute);

  if (includeLoop && anchors.length > 0 && !anchors.some((anchor) => anchor.minute === 1440)) {
    const first = anchors.find((anchor) => anchor.minute === 0) || anchors[0];
    anchors.push({ minute: 1440, val: first.val });
  }

  return anchors;
}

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

  if (typeof points[0].minuteIdx === 'number' && typeof lastPt.minuteIdx === 'number') {
    let low = 0;
    let high = points.length - 1;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      const midMinute = points[mid].minuteIdx
        ?? Math.round(mid * (PROFILE_SPAN_MINUTES / Math.max(1, points.length - 1)));
      if (midMinute <= safeMin) {
        low = mid;
      } else {
        high = mid;
      }
    }
    pt1 = points[low];
    pt2 = points[high];
  } else {
    for (let i = 0; i < points.length - 1; i++) {
      const m1 = points[i].minuteIdx ?? Math.round(i * (PROFILE_SPAN_MINUTES / Math.max(1, points.length - 1)));
      const m2 = points[i + 1].minuteIdx ?? Math.round((i + 1) * (PROFILE_SPAN_MINUTES / Math.max(1, points.length - 1)));
      if (m1 <= safeMin && m2 >= safeMin) {
        pt1 = points[i];
        pt2 = points[i + 1];
        break;
      }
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

  let low = 0;
  let high = existingMinuteKeys.length - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const anchor = existingMinuteKeys[mid];
    if (!anchor || !Number.isFinite(anchor.minute)) {
      return 0;
    }
    if (anchor.minute === minuteIdx) {
      return anchor.val;
    }
    if (anchor.minute < minuteIdx) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (low === 0) {
    return existingMinuteKeys[0].val;
  }
  if (low >= existingMinuteKeys.length) {
    return existingMinuteKeys.at(-1)!.val;
  }

  const prev = existingMinuteKeys[low - 1];
  const next = existingMinuteKeys[low];
  if (prev.minute === next.minute) {
    return prev.val;
  }

  const frac = (minuteIdx - prev.minute) / (next.minute - prev.minute);
  return Math.round(prev.val + frac * (next.val - prev.val));
}

function resampleProfileForInterval(
  profile: InternetProfileItem,
  intervalMinutes: number,
  includeLoop: boolean
): InternetProfileItem {
  const safeInterval = Math.max(1, Math.min(60, intervalMinutes));
  const source = profile.hourly || profile.daily || {};
  const existingMinuteKeys = parseProfileMinuteAnchors(source, includeLoop);
  const totalSteps = Math.floor(1380 / safeInterval);
  const newHourly: Record<string, number> = {};

  for (let i = 0; i <= totalSteps; i++) {
    const minuteIdx = Math.min(1380, i * safeInterval);
    const timeStr = formatMinuteToHHMM(minuteIdx);
    newHourly[timeStr] = getInterpolatedValueForMinute(timeStr, minuteIdx, source, existingMinuteKeys);
  }

  return {
    ...profile,
    hourly: newHourly
  };
}

/**
 * Resamples and flattens a profile's hourly map down to strictly 24 hourly anchor points ('00:00' through '23:00').
 */
export function resampleProfileHourly(profile: InternetProfileItem): InternetProfileItem {
  return resampleProfileForInterval(profile, 60, false);
}

/**
 * Resamples a profile to the selected interval using its nearest minute anchors
 * (e.g. simplifies a 10-minute profile to 30-minute reference points).
 */
export function resampleProfileToInterval(
  profile: InternetProfileItem,
  intervalMinutes: number
): InternetProfileItem {
  return resampleProfileForInterval(profile, intervalMinutes, true);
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
  const minuteKeysWithLoop = parseProfileMinuteAnchors(hourly, true);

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
