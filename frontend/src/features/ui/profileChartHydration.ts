/**
 * Pure data-hydration helpers for interactive traffic chart editing.
 */

export const hydrateSubHourlyPoints = (
  hourly: Record<string, number>,
  newInterval: number
): { updatedHourly: Record<string, number>; modified: boolean } => {
  const totalSteps = Math.floor(1380 / newInterval);
  const updatedHourly = { ...hourly };
  let modified = false;

  for (let i = 0; i <= totalSteps; i++) {
    const minuteIdx = Math.min(1380, i * newInterval);
    const hh = String(Math.floor(minuteIdx / 60)).padStart(2, '0');
    const mm = String(minuteIdx % 60).padStart(2, '0');
    const key = `${hh}:${mm}`;

    if (updatedHourly[key] === undefined) {
      const h1 = Math.min(22, Math.floor(minuteIdx / 60));
      const mInH = minuteIdx - h1 * 60;
      const frac = mInH / 60;
      const k1 = `${String(h1).padStart(2, '0')}:00`;
      const k2 = `${String(h1 + 1).padStart(2, '0')}:00`;
      const v1 = hourly?.[k1] ?? 0;
      const v2 = hourly?.[k2] ?? v1;
      updatedHourly[key] = Math.round(v1 + frac * (v2 - v1));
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
