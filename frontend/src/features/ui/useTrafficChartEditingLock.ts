import { useEffect, type RefObject } from 'react';
import { cancelFrame } from './trafficChartScheduling';

interface UseTrafficChartEditingLockParams {
  readonly isSimulating: boolean;
  readonly dragFrameRef: RefObject<number | null>;
  readonly pendingDragRef: RefObject<{ hour: string; val: number } | null>;
  readonly lastSentDragRef: RefObject<string>;
  readonly draggingHourRef: RefObject<string | null>;
  readonly setDraggingHour: (hour: string | null) => void;
  readonly setPendingInterval: (interval: number | null) => void;
}

/**
 * Cancels in-flight edits and pending resample prompts as soon as the simulation starts,
 * keeping the running profile locked against changes.
 */
export function useTrafficChartEditingLock({
  isSimulating,
  dragFrameRef,
  pendingDragRef,
  lastSentDragRef,
  draggingHourRef,
  setDraggingHour,
  setPendingInterval,
}: UseTrafficChartEditingLockParams): void {
  useEffect(() => {
    if (!isSimulating) return;
    if (dragFrameRef.current !== null) {
      cancelFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    pendingDragRef.current = null;
    lastSentDragRef.current = '';
    if (draggingHourRef.current !== null) {
      draggingHourRef.current = null;
      setDraggingHour(null);
    }
    setPendingInterval(null);
  }, [
    isSimulating,
    dragFrameRef,
    pendingDragRef,
    lastSentDragRef,
    draggingHourRef,
    setDraggingHour,
    setPendingInterval,
  ]);
}
