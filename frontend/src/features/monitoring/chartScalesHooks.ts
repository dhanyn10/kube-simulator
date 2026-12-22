import { useMemo, useState, useCallback, type MouseEvent } from 'react';
import { TimeRangeFilter } from './types';
import {
  generateYAxisScale,
  generateXAxisTicks,
  getXAxisUnit,
  getIntervalCapacity,
  getScrubberTimeLabel,
} from './chartAxisHelpers';

/**
 * Derives chart axis scales from the current value range and time interval.
 *
 * @param dynamicMax - Upper bound of the data, used for the Y scale.
 * @param unit - Y axis unit suffix (e.g. `'%'` or `'MB'`).
 * @param interval - Selected time-range filter that drives the X axis.
 * @param tickCount - Number of Y axis ticks to generate.
 * @returns Memoized `yScale`, `xTicks`, and `xAxisUnit`.
 */
export const useChartScales = (
  dynamicMax: number,
  unit: string = '',
  interval?: TimeRangeFilter,
  tickCount: number = 3
) => {
  const yScale = useMemo(() => generateYAxisScale(dynamicMax, unit, tickCount), [dynamicMax, unit, tickCount]);
  const xTicks = useMemo(() => generateXAxisTicks(interval), [interval]);
  const xAxisUnit = useMemo(() => getXAxisUnit(interval), [interval]);
  return { yScale, xTicks, xAxisUnit };
};

export interface ChartHoverState {
  percent: number;
  timeLabel: string;
}

/**
 * Chart model with hover/scrubber interaction layered on top of `useChartScales`.
 *
 * @param dynamicMax - Upper bound of the data, used for the Y scale.
 * @param unit - Y axis unit suffix.
 * @param interval - Selected time-range filter driving the X axis and time labels.
 * @param tickCount - Number of Y axis ticks to generate.
 * @returns Axis scales, the interval capacity (point count), the current hover
 * state (`percent` and `timeLabel`, or `null`), and the mouse move/leave handlers
 * to attach to the chart container.
 */
export const useInteractiveChartModel = (
  dynamicMax: number,
  unit: string = '',
  interval?: TimeRangeFilter,
  tickCount: number = 3
) => {
  const { yScale, xTicks, xAxisUnit } = useChartScales(dynamicMax, unit, interval, tickCount);
  const capacity = getIntervalCapacity(interval);
  const [hoverState, setHoverState] = useState<ChartHoverState | null>(null);

  const handleMouseMove = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const percent = Math.round((x / rect.width) * 1000) / 10;
    const timeLabel = getScrubberTimeLabel(percent, interval);
    setHoverState({ percent, timeLabel });
  }, [interval]);

  const handleMouseLeave = useCallback(() => {
    setHoverState(null);
  }, []);

  return {
    yScale,
    xTicks,
    xAxisUnit,
    capacity,
    hoverState,
    handleMouseMove,
    handleMouseLeave,
  };
};
