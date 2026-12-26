import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { calculateMinutePoint } from './kubechartProfile';
import { calculateProfileHoverData } from './kubechartInteraction';
import type { ChartPoint, ProfileHoverData } from './kubechartTypes';
import { cancelFrame, scheduleFrame } from './trafficChartScheduling';

/**
 * Resolves the active minute-of-day from optional minute/hour props.
 */
export const resolveProfileMinuteIndex = (
  currentMinuteIndex?: number,
  currentHourIndex?: number
): number => {
  if (typeof currentMinuteIndex === 'number') {
    return currentMinuteIndex;
  }
  if (typeof currentHourIndex === 'number') {
    return currentHourIndex * 60;
  }
  return 0;
};

export interface ProfileChartInteractionOptions {
  readonly points: ChartPoint[];
  readonly minuteIdx: number;
  readonly minVal: number;
  readonly maxVal: number;
  readonly chartHeight: number;
  readonly padTop: number;
  readonly padLeft: number;
  readonly chartWidth: number;
}

/**
 * Shared hover/active-point state for read-only and mini traffic profile charts.
 * Pointer moves are coalesced to at most one state update per animation frame.
 */
export function useProfileChartInteraction({
  points,
  minuteIdx,
  minVal,
  maxVal,
  chartHeight,
  padTop,
  padLeft,
  chartWidth
}: ProfileChartInteractionOptions) {
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);
  const pendingHoverRef = useRef<ProfileHoverData | null>(null);
  const hoverFrameRef = useRef<number | null>(null);

  const currentPt = useMemo(
    () => calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop),
    [points, minuteIdx, minVal, maxVal, chartHeight, padTop]
  );

  const cancelPendingHover = useCallback(() => {
    if (hoverFrameRef.current !== null) {
      cancelFrame(hoverFrameRef.current);
      hoverFrameRef.current = null;
    }
    pendingHoverRef.current = null;
  }, []);

  useEffect(() => cancelPendingHover, [cancelPendingHover]);

  const handlePointerMove = useCallback((event: React.PointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    pendingHoverRef.current = calculateProfileHoverData(
      event.clientX - rect.left,
      event.clientY - rect.top,
      rect.width,
      rect.height,
      padLeft,
      chartWidth,
      points
    );
    if (hoverFrameRef.current !== null) return;
    hoverFrameRef.current = scheduleFrame(() => {
      hoverFrameRef.current = null;
      setHoverData(pendingHoverRef.current);
    });
  }, [padLeft, chartWidth, points]);

  const handlePointerLeave = useCallback(() => {
    cancelPendingHover();
    setHoverData(null);
  }, [cancelPendingHover]);

  return { hoverData, currentPt, handlePointerMove, handlePointerLeave };
}
