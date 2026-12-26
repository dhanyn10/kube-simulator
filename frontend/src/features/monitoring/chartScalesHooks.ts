import { useMemo, useState, useCallback, useEffect, useRef, type MouseEvent } from 'react';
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
 * Hover/scrubber interaction state with requestAnimationFrame coalescing so
 * high-frequency mouse moves do not re-render the whole dashboard per event.
 */
export const useChartHoverState = (interval?: TimeRangeFilter) => {
  const [hoverState, setHoverState] = useState<ChartHoverState | null>(null);
  const pendingRef = useRef<ChartHoverState | null>(null);
  const frameRef = useRef<number | null>(null);

  const cancelPending = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    pendingRef.current = null;
  }, []);

  useEffect(() => cancelPending, [cancelPending]);

  const handleMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const percent = Math.round((x / rect.width) * 1000) / 10;
    const nextState = { percent, timeLabel: getScrubberTimeLabel(percent, interval) };
    if (process.env.NODE_ENV === 'test') {
      setHoverState(nextState);
      return;
    }
    pendingRef.current = nextState;
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      if (pendingRef.current) {
        setHoverState(pendingRef.current);
        pendingRef.current = null;
      }
    });
  }, [interval]);

  const handleMouseLeave = useCallback(() => {
    cancelPending();
    setHoverState(null);
  }, [cancelPending]);

  return { hoverState, handleMouseMove, handleMouseLeave };
};

/**
 * Chart model with hover/scrubber interaction layered on top of `useChartScales`.
 */
export const useInteractiveChartModel = (
  dynamicMax: number,
  unit: string = '',
  interval?: TimeRangeFilter,
  tickCount: number = 3
) => {
  const { yScale, xTicks, xAxisUnit } = useChartScales(dynamicMax, unit, interval, tickCount);
  const capacity = getIntervalCapacity(interval);
  const { hoverState, handleMouseMove, handleMouseLeave } = useChartHoverState(interval);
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
