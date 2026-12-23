import { useMemo, useState } from 'react';
import type React from 'react';
import { calculateMinutePoint } from './kubechartProfile';
import { calculateProfileHoverData } from './kubechartInteraction';
import type { ChartPoint, ProfileHoverData } from './kubechartTypes';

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
  const currentPt = useMemo(
    () => calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop),
    [points, minuteIdx, minVal, maxVal, chartHeight, padTop]
  );

  const handlePointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const data = calculateProfileHoverData(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      padLeft,
      chartWidth,
      points
    );
    setHoverData(data);
  };

  const handlePointerLeave = () => {
    setHoverData(null);
  };

  return { hoverData, currentPt, handlePointerMove, handlePointerLeave };
}
