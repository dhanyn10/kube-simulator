import { useCallback, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChartPoint, ProfileHoverData } from './kubechartTypes';

interface UseTrafficChartKeyboardParams {
  readonly points: ChartPoint[];
  readonly minuteIdx: number;
  readonly minVal: number;
  readonly maxVal: number;
  readonly editingLocked?: boolean;
  readonly onUpdatePoint: (hour: string, newValue: number) => void;
  readonly onHoverChange: (data: ProfileHoverData | null) => void;
}

const toHoverData = (point: ChartPoint, value = point.val): ProfileHoverData => ({
  x: point.x,
  y: point.y,
  val: value,
  hourStr: point.hour,
  minuteIndex: point.minuteIdx,
  pointMinuteIndex: point.minuteIdx,
});

const findNearestPointIndex = (points: ChartPoint[], minuteIdx: number): number => {
  if (points.length === 0) return -1;
  let nearestIndex = 0;
  let smallestDiff = Infinity;
  for (let index = 0; index < points.length; index++) {
    const diff = Math.abs(points[index].minuteIdx - minuteIdx);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      nearestIndex = index;
    }
  }
  return nearestIndex;
};

/**
 * Provides keyboard selection/adjustment for the interactive traffic points:
 * Left/Right selects a point, Up/Down edits its value, Escape clears selection.
 */
export function useTrafficChartKeyboard({
  points,
  minuteIdx,
  minVal,
  maxVal,
  editingLocked = false,
  onUpdatePoint,
  onHoverChange
}: UseTrafficChartKeyboardParams) {
  const onUpdatePointRef = useRef(onUpdatePoint);
  onUpdatePointRef.current = onUpdatePoint;
  const onHoverChangeRef = useRef(onHoverChange);
  onHoverChangeRef.current = onHoverChange;
  const selectedIndexRef = useRef<number | null>(null);

  return useCallback(
    (event: KeyboardEvent<SVGRectElement>) => {
      if (points.length === 0) return;
      const key = event.key;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape'].includes(key)) return;

      event.preventDefault();
      if (key === 'Escape') {
        selectedIndexRef.current = null;
        onHoverChangeRef.current(null);
        return;
      }

      let index = selectedIndexRef.current;
      if (index === null || index < 0 || index >= points.length) {
        index = findNearestPointIndex(points, minuteIdx);
      }

      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const delta = key === 'ArrowRight' ? 1 : -1;
        index = Math.max(0, Math.min(points.length - 1, index + delta));
        selectedIndexRef.current = index;
        onHoverChangeRef.current(toHoverData(points[index]));
        return;
      }

      const point = points[index];
      selectedIndexRef.current = index;
      if (editingLocked) {
        onHoverChangeRef.current(toHoverData(point));
        return;
      }
      const step = Math.max(10, Math.round((maxVal - minVal) / 20));
      const delta = key === 'ArrowUp' ? step : -step;
      const nextValue = Math.max(10, Math.min(maxVal, point.val + delta));
      onUpdatePointRef.current(point.hour, nextValue);
      onHoverChangeRef.current(toHoverData(point, nextValue));
    },
    [points, minuteIdx, minVal, maxVal, editingLocked]
  );
}
