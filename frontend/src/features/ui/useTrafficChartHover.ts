import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import { calculateProfileHoverData } from './kubechartInteraction';
import type { ChartPoint, ProfileHoverData } from './kubechartTypes';
import { cancelFrame, scheduleFrame } from './trafficChartScheduling';

interface UseTrafficChartHoverParams {
  readonly points: ChartPoint[];
  readonly padLeft: number;
  readonly chartWidth: number;
  readonly draggingHourRef: React.RefObject<string | null>;
  readonly isDragging: boolean;
}

/**
 * Hover state for the interactive traffic chart. Pointer moves are coalesced
 * to at most one state update per animation frame and suppressed while dragging.
 */
export function useTrafficChartHover({
  points,
  padLeft,
  chartWidth,
  draggingHourRef,
  isDragging,
}: UseTrafficChartHoverParams) {
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);
  const pendingHoverRef = useRef<ProfileHoverData | null>(null);
  const hoverFrameRef = useRef<number | null>(null);

  const cancelPendingHover = useCallback(() => {
    if (hoverFrameRef.current !== null) {
      cancelFrame(hoverFrameRef.current);
      hoverFrameRef.current = null;
    }
    pendingHoverRef.current = null;
  }, []);

  useEffect(() => cancelPendingHover, [cancelPendingHover]);

  const clearHover = useCallback(() => {
    cancelPendingHover();
    setHoverData(null);
  }, [cancelPendingHover]);

  const handleGraphPointerMove = (event: React.PointerEvent<SVGRectElement>) => {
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
    if (isDragging || hoverFrameRef.current !== null) return;
    hoverFrameRef.current = scheduleFrame(() => {
      hoverFrameRef.current = null;
      if (draggingHourRef.current) return;
      setHoverData(pendingHoverRef.current);
    });
  };

  const handleGraphPointerLeave = () => {
    if (isDragging) return;
    clearHover();
  };

  return { hoverData, setHoverData, clearHover, handleGraphPointerMove, handleGraphPointerLeave };
}
