/**
 * Pure data-hydration helpers for interactive traffic chart editing.
 */

import {
  getInterpolatedValueForMinute,
  parseProfileMinuteAnchors,
} from './kubechartProfile';

export const hydrateSubHourlyPoints = (
  hourly: Record<string, number>,
  newInterval: number
): { updatedHourly: Record<string, number>; modified: boolean } => {
  const totalSteps = Math.floor(1380 / newInterval);
  const updatedHourly = { ...hourly };
  const anchors = parseProfileMinuteAnchors(hourly, true);
  let modified = false;

  for (let i = 0; i <= totalSteps; i++) {
    const minuteIdx = Math.min(1380, i * newInterval);
    const hh = String(Math.floor(minuteIdx / 60)).padStart(2, '0');
    const mm = String(minuteIdx % 60).padStart(2, '0');
    const key = `${hh}:${mm}`;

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
