/**
 * Axis scaling, ticks, and scrubber-label helpers for system-monitor charts.
 */

import type { TimeRangeFilter } from './types';

export interface XAxisTick {
  label: string;
  minute: number;
  percent: number;
}

export interface YAxisScaleTick {
  value: number;
  label: string;
  percentFromTop: number;
}

interface YAxisScale {
  maxVal: number;
  ticks: YAxisScaleTick[];
}

interface XAxisScaleMeta {
  unit: string;
  stepLabel: string;
  windowLabel: string;
}

/**
 * Resolves interval minutes for simulation profile calculation.
 * Default is 60 minutes (1 hour), and dynamic up to 5 minutes.
 */
export const parseIntervalMinutes = (interval?: TimeRangeFilter): number => {
  switch (interval) {
    case '1m':
      return 1;
    case '5m':
      return 5;
    case '10m':
      return 10;
    case '15m':
      return 15;
    case '30m':
      return 30;
    case '1h':
    default:
      return 60;
  }
};

/**
 * Returns the unit name for the active X-axis interval ('Minutes' or 'Hours').
 */
export const getXAxisUnit = (interval?: TimeRangeFilter): string => {
  return interval === '1h' ? 'Hours' : 'Minutes';
};

/**
 * Returns the number of visible interval divisions (capacity) across the chart viewport.
 * 24 divisions for 1h (24 hours full cycle), 12 divisions for sub-hour views (e.g. 12 * 5m = 60m).
 */
export const getIntervalCapacity = (interval?: TimeRangeFilter): number => {
  if (interval === '1h') return 24;
  return 12;
};

/**
 * Returns Google Maps / Oscilloscope style scale metadata for the active X-axis interval.
 */
export const getXAxisScaleMeta = (interval?: TimeRangeFilter): XAxisScaleMeta => {
  const unit = getXAxisUnit(interval);
  const capacity = getIntervalCapacity(interval);
  if (interval === '1h') {
    return {
      unit,
      stepLabel: '1h / div',
      windowLabel: `${capacity} Hours`,
    };
  }
  const mins = parseIntervalMinutes(interval);
  return {
    unit,
    stepLabel: `${mins}m / div`,
    windowLabel: `${capacity * mins} Minutes`,
  };
};

/**
 * Determines dynamic step in minutes based on active interval.
 */
export const getIntervalStepMinutes = (interval?: TimeRangeFilter): number => {
  return parseIntervalMinutes(interval);
};

/**
 * Generates dynamic X-axis time marks and percentage positions following the chosen timing interval.
 * Like Google Maps zoom: e.g. for 5m interval, ticks progress 0, 5, 10, 15, 20... with 'Minutes' label.
 */
export const generateXAxisTicks = (interval?: TimeRangeFilter): XAxisTick[] => {
  const capacity = getIntervalCapacity(interval);
  const step = interval === '1h' ? 1 : parseIntervalMinutes(interval);
  const ticks: XAxisTick[] = [];

  for (let i = 0; i <= capacity; i++) {
    const val = i * step;
    const percent = Math.round((i / capacity) * 1000) / 10;
    ticks.push({
      label: String(val),
      minute: val,
      percent,
    });
  }

  return ticks;
};

/**
 * Formats hover scrubber time label based on active interval scale and hover percentage.
 */
export const getScrubberTimeLabel = (percent: number, interval?: TimeRangeFilter): string => {
  const capacity = getIntervalCapacity(interval);
  const step = interval === '1h' ? 1 : parseIntervalMinutes(interval);
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const slotIndex = Math.round((clampedPercent / 100) * Math.max(0, capacity - 1));
  const currentVal = slotIndex * step;
  if (interval === '1h') {
    return `${currentVal}h`;
  }
  return `${currentVal} min`;
};

/**
 * Resolves the series data value corresponding to the hovered scrubber percentage.
 * Chart data streams right-aligned across `capacity - 1` visual slots, so the hovered
 * slot is mapped onto the visible tail of the series rather than raw index 0.
 */
export const resolveScrubberPointValue = <T>(
  data: T[],
  fallback: T,
  hoverPercent: number,
  capacity: number
): T => {
  const len = data.length;
  if (len === 0) return fallback;
  const effectiveCap = Math.max(1, capacity);
  const visibleData = len > effectiveCap ? data.slice(-effectiveCap) : data;
  const visibleLen = visibleData.length;
  const clampedPercent = Math.max(0, Math.min(100, hoverPercent));
  const slotPos = (clampedPercent / 100) * Math.max(0, effectiveCap - 1);
  const startSlot = effectiveCap - visibleLen;
  const slotIdx = Math.round(slotPos - startSlot);
  if (slotIdx < 0 || slotIdx >= visibleLen) return fallback;
  const value = visibleData[slotIdx];
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
    return fallback;
  }
  return value;
};

/**
 * Calculates a clean, human-friendly ceiling number for graph scaling.
 */
export const getNiceCeiling = (target: number): number => {
  const power = Math.pow(10, Math.floor(Math.log10(target)));
  const fraction = target / power;

  if (fraction <= 1) return 1 * power;
  if (fraction <= 1.5) return 1.5 * power;
  if (fraction <= 2) return 2 * power;
  if (fraction <= 2.5) return 2.5 * power;
  if (fraction <= 5) return 5 * power;
  return 10 * power;
};

/**
 * Calculates a dynamic Y-axis maximum that scales up when peak exceeds current boundaries,
 * and scales down when values drop (similar to Windows Task Manager autoscaling),
 * rounding to clean, human-readable numbers with headroom.
 */
export const calculateDynamicYMax = (
  values: number[],
  minFloor: number = 100,
  headroom: number = 1.15
): number => {
  const len = values?.length ?? 0;
  if (len === 0) {
    return minFloor;
  }
  let peak = 0;
  for (const v of values) {
    if (v > peak) peak = v;
  }
  if (peak <= 0) {
    return minFloor;
  }
  const target = peak * headroom;
  if (target <= minFloor) {
    return minFloor;
  }
  return Math.round(getNiceCeiling(target));
};

/**
 * Generates dynamic Y-axis tick values and formatted labels (Windows Task Manager style).
 */
export const generateYAxisScale = (
  maxVal: number,
  unit: string = '',
  tickCount: number = 3
): YAxisScale => {
  const safeCount = Math.max(2, tickCount);
  const ticks: YAxisScaleTick[] = [];
  const step = maxVal / (safeCount - 1);

  for (let i = safeCount - 1; i >= 0; i--) {
    const val = Math.round(i * step);
    const percentFromTop = Math.round(((maxVal - val) / Math.max(1, maxVal)) * 100);
    const label = `${val.toLocaleString('en-US')}${unit}`;
    ticks.push({ value: val, label, percentFromTop });
  }

  return { maxVal, ticks };
};
