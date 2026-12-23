/**
 * Pure data-hydration helpers for interactive traffic chart editing.
 */

import {
  getInterpolatedValueForMinute,
  parseProfileMinuteAnchors,
} from './kubechartProfile';
import {
  PROFILE_LAST_ANCHOR_MINUTE,
  formatMinuteToHHMM,
  normalizeIntervalMinutes,
} from './kubechartCore';

export const hydrateSubHourlyPoints = (
  hourly: Record<string, number>,
  newInterval: number
): { updatedHourly: Record<string, number>; modified: boolean } => {
  const safeInterval = normalizeIntervalMinutes(newInterval);
  const totalSteps = Math.floor(PROFILE_LAST_ANCHOR_MINUTE / safeInterval);
  const updatedHourly = { ...hourly };
  const anchors = parseProfileMinuteAnchors(hourly, true);
  let modified = false;

  for (let i = 0; i <= totalSteps; i++) {
    const minuteIdx = Math.min(PROFILE_LAST_ANCHOR_MINUTE, i * safeInterval);
    const key = formatMinuteToHHMM(minuteIdx);

    if (updatedHourly[key] === undefined) {
      updatedHourly[key] = getInterpolatedValueForMinute(key, minuteIdx, hourly, anchors);
      modified = true;
    }
  }

  return { updatedHourly, modified };
};

export const hydrateMissingPoints = (
  hourly: Record<string, number>,
  points: Array<{ hour: string; val: number }>
): { updatedHourly: Record<string, number>; modified: boolean } => {
  const updatedHourly = { ...hourly };
  let modified = false;

  for (const pt of points) {
    if (updatedHourly[pt.hour] === undefined) {
      updatedHourly[pt.hour] = pt.val;
      modified = true;
    }
  }

  return { updatedHourly, modified };
};
