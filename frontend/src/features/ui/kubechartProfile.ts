import type { InternetProfileItem, TimeSeriesPoint } from './kubechartTypes';
import {
  MINUTES_IN_DAY,
  PROFILE_LAST_ANCHOR_MINUTE,
  PROFILE_SPAN_MINUTES,
  formatMinuteToHHMM,
  normalizeIntervalMinutes,
  parseMinuteKey,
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
    .map((key) => ({ minute: parseMinuteKey(key), val: Number(hourly[key]) }))
    .filter((anchor): anchor is ProfileMinuteAnchor =>
      anchor.minute !== null && Number.isFinite(anchor.minute) && Number.isFinite(anchor.val)
    )
    .sort((a, b) => a.minute - b.minute);

  if (includeLoop && anchors.length > 0 && !anchors.some((anchor) => anchor.minute === PROFILE_SPAN_MINUTES)) {
    const first = anchors.find((anchor) => anchor.minute === 0) || anchors[0];
    anchors.push({ minute: PROFILE_SPAN_MINUTES, val: first.val });
  }

  return anchors;
}

type ProfileChartPoint = {
  x: number;
  y: number;
  val: number;
  hour: string;
  minuteIdx?: number;
};

const fallbackMinuteAtIndex = (index: number, totalPoints: number): number =>
  Math.round(index * (PROFILE_SPAN_MINUTES / Math.max(1, totalPoints - 1)));

const calculateProfilePointY = (
  value: number,
  minVal: number,
  maxVal: number,
  chartHeight: number,
  padTop: number
): number => {
  const safeMin = Number.isFinite(minVal) ? minVal : 0;
  const safeMax = Number.isFinite(maxVal) ? maxVal : safeMin;
  const safeHeight = Number.isFinite(chartHeight) ? chartHeight : 0;
  const safePadTop = Number.isFinite(padTop) ? padTop : 0;
  const range = Math.max(1, safeMax - safeMin);
  return safePadTop + safeHeight - ((value - safeMin) / range) * safeHeight;
};

const buildMinutePoint = (
  point: ProfileChartPoint,
  safeMin: number,
  minVal: number,
  maxVal: number,
  chartHeight: number,
  padTop: number
) => ({
  x: point.x,
  y: calculateProfilePointY(point.val, minVal, maxVal, chartHeight, padTop),
  val: point.val,
  hour: formatMinuteToHHMM(safeMin)
});

const findBracketingPointsBinary = (
  points: ProfileChartPoint[],
  safeMin: number
): { pt1: ProfileChartPoint; pt2: ProfileChartPoint } => {
  let low = 0;
  let high = points.length - 1;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    const midMinute = points[mid].minuteIdx ?? fallbackMinuteAtIndex(mid, points.length);
    if (midMinute <= safeMin) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return { pt1: points[low], pt2: points[high] };
};

const findBracketingPointsLinear = (
  points: ProfileChartPoint[],
  safeMin: number
): { pt1: ProfileChartPoint; pt2: ProfileChartPoint } => {
  for (let i = 0; i < points.length - 1; i++) {
    const m1 = points[i].minuteIdx ?? fallbackMinuteAtIndex(i, points.length);
    const m2 = points[i + 1].minuteIdx ?? fallbackMinuteAtIndex(i + 1, points.length);
    if (m1 <= safeMin && m2 >= safeMin) {
      return { pt1: points[i], pt2: points[i + 1] };
    }
  }
  return { pt1: points[0], pt2: points.at(-1) || points[0] };
};

const findBracketingPoints = (
  points: ProfileChartPoint[],
  safeMin: number
): { pt1: ProfileChartPoint; pt2: ProfileChartPoint } => {
  const first = points[0];
  const last = points.at(-1) || first;
  const hasExplicitMinutes =
    typeof first.minuteIdx === 'number' && typeof last.minuteIdx === 'number';
  return hasExplicitMinutes
    ? findBracketingPointsBinary(points, safeMin)
    : findBracketingPointsLinear(points, safeMin);
};

const interpolateProfilePoint = (
  pt1: ProfileChartPoint,
  pt2: ProfileChartPoint,
  safeMin: number,
  minVal: number,
  maxVal: number,
  chartHeight: number,
  padTop: number
) => {
  const m1 = pt1.minuteIdx ?? 0;
  const m2 = pt2.minuteIdx ?? PROFILE_SPAN_MINUTES;
  const span = m2 - m1;
  const frac = span > 0 ? Math.min(1, Math.max(0, (safeMin - m1) / span)) : 0;
  const x = pt1.x + frac * (pt2.x - pt1.x);
  const val = Math.round(pt1.val + frac * (pt2.val - pt1.val));
  const y = calculateProfilePointY(val, minVal, maxVal, chartHeight, padTop);
  return { x, y, val, hour: formatMinuteToHHMM(safeMin) };
};

/**
 * Calculates minute-level interpolated point coordinates on a profile chart path.
 */
export function calculateMinutePoint(
  points: ProfileChartPoint[],
  minuteIndex: number,
  minVal: number,
  maxVal: number,
  chartHeight: number,
  padTop: number
) {
  if (!points || points.length === 0) {
    return { x: 0, y: 0, val: 0, hour: '00:00' };
  }

  const finiteMinute = Number.isFinite(minuteIndex) ? minuteIndex : 0;
  const safeMin = ((Math.floor(finiteMinute) % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const first = points[0];
  const firstMinIdx = first.minuteIdx ?? 0;
  if (safeMin <= firstMinIdx) {
    return buildMinutePoint(first, safeMin, minVal, maxVal, chartHeight, padTop);
  }

  const lastPt = points.at(-1) || first;
  const lastMinIdx = lastPt.minuteIdx ?? PROFILE_SPAN_MINUTES;
  if (safeMin >= lastMinIdx) {
    return buildMinutePoint(lastPt, safeMin, minVal, maxVal, chartHeight, padTop);
  }

  const { pt1, pt2 } = findBracketingPoints(points, safeMin);
  return interpolateProfilePoint(pt1, pt2, safeMin, minVal, maxVal, chartHeight, padTop);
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
  if (!prev || !next) {
    return 0;
  }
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
  const safeInterval = normalizeIntervalMinutes(intervalMinutes);
  const source = profile.hourly || profile.daily || {};
  const existingMinuteKeys = parseProfileMinuteAnchors(source, includeLoop);
  const totalSteps = Math.floor(PROFILE_LAST_ANCHOR_MINUTE / safeInterval);
  const newHourly: Record<string, number> = {};

  for (let i = 0; i <= totalSteps; i++) {
    const minuteIdx = Math.min(PROFILE_LAST_ANCHOR_MINUTE, i * safeInterval);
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
  const safeInterval = normalizeIntervalMinutes(intervalMinutes);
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
