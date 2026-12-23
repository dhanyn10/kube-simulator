import type { ProfileHoverData } from './kubechartTypes';
import { HOURS_OF_DAY, PROFILE_SPAN_MINUTES } from './kubechartCore';

/**
 * Calculates dynamic label step stride so time labels on the X-axis adapt cleanly
 * based on chart pixel width and interval density without crowding or colliding.
 */
export function calculateDynamicLabelStep(
  chartWidth: number,
  totalPoints: number,
  minSpacingPx: number = 50
): number {
  if (totalPoints <= 1 || chartWidth <= 0) return 1;
  const pixelsPerPoint = chartWidth / (totalPoints - 1);
  return Math.max(1, Math.ceil(minSpacingPx / pixelsPerPoint));
}

function calculateChartRatioFromX(
  mouseX: number,
  rectWidth: number,
  width: number,
  padLeft: number,
  padRight: number,
  chartWidth: number
): number {
  const safeRectWidth = rectWidth > 0 ? rectWidth : 1;
  const relativeX = (mouseX / safeRectWidth) * width;
  const clampedX = Math.max(padLeft, Math.min(width - padRight, relativeX));
  if (chartWidth <= 0) return 0;
  return Math.min(1, Math.max(0, (clampedX - padLeft) / chartWidth));
}

/**
 * Calculates hour index from a mouse/pointer event X coordinate over the chart width.
 */
export function calculateHourIndexFromX(
  mouseX: number,
  rectWidth: number,
  width: number,
  padLeft: number,
  padRight: number,
  chartWidth: number
): number {
  const ratio = calculateChartRatioFromX(mouseX, rectWidth, width, padLeft, padRight, chartWidth);
  return Math.min(HOURS_OF_DAY.length - 1, Math.max(0, Math.round(ratio * (HOURS_OF_DAY.length - 1))));
}

/**
 * Calculates minute index (0..1439) from a mouse/pointer event X coordinate over the chart width.
 */
export function calculateMinuteIndexFromX(
  mouseX: number,
  rectWidth: number,
  width: number,
  padLeft: number,
  padRight: number,
  chartWidth: number
): number {
  const ratio = calculateChartRatioFromX(mouseX, rectWidth, width, padLeft, padRight, chartWidth);
  return Math.min(PROFILE_SPAN_MINUTES, Math.max(0, Math.round(ratio * PROFILE_SPAN_MINUTES)));
}

/**
 * Calculates new Y value when dragging a chart point on the interactive profile chart.
 */
export function calculateYValueFromPointer(
  clientY: number,
  rectHeight: number,
  height: number,
  padTop: number,
  chartHeight: number,
  minVal: number,
  maxVal: number
): number {
  const svgY = (clientY / rectHeight) * height;
  const clampedY = Math.max(padTop, Math.min(padTop + chartHeight, svgY));
  const ratio = (padTop + chartHeight - clampedY) / chartHeight;
  const calculatedVal = Math.round(minVal + ratio * (maxVal - minVal));
  return Math.max(10, Math.min(maxVal, calculatedVal));
}

function resolvePointMinuteIndex(point: { hour: string; minuteIdx?: number }, fallback: number): number {
  if (typeof point.minuteIdx === 'number') {
    return point.minuteIdx;
  }
  const parts = point.hour.split(':');
  if (parts.length === 2) {
    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);
    if (Number.isFinite(hours) && Number.isFinite(minutes)) {
      return hours * 60 + minutes;
    }
  }
  return fallback;
}

/**
 * Calculates exact hover point data (100% aligned with cursor X position) for traffic profile charts.
 * Returns null if the pointer is outside the valid graph bounds.
 */
export function calculateProfileHoverData(
  relativeX: number,
  relativeY: number,
  rectWidth: number,
  rectHeight: number,
  padLeft: number,
  chartWidth: number,
  points: { x: number; y: number; val: number; hour: string; minuteIdx?: number }[]
): ProfileHoverData | null {
  if (
    relativeX < 0 ||
    relativeX > rectWidth ||
    relativeY < 0 ||
    relativeY > rectHeight ||
    rectWidth <= 0 ||
    rectHeight <= 0 ||
    !points ||
    points.length === 0
  ) {
    return null;
  }

  const ratio = Math.max(0, Math.min(1, relativeX / rectWidth));
  const cursorSvgX = padLeft + ratio * chartWidth;

  let low = 0;
  let high = points.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (points[mid].x < cursorSvgX) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  let closestIndex = low < points.length ? low : points.length - 1;
  if (low > 0) {
    const previousIndex = low - 1;
    const previousDiff = Math.abs(points[previousIndex].x - cursorSvgX);
    const currentDiff = Math.abs(points[closestIndex].x - cursorSvgX);
    if (previousDiff <= currentDiff) {
      closestIndex = previousIndex;
    }
  }

  const targetPoint = points[closestIndex];
  const totalMinutes = Math.min(PROFILE_SPAN_MINUTES, Math.max(0, Math.round(ratio * PROFILE_SPAN_MINUTES)));

  return {
    x: targetPoint.x,
    y: targetPoint.y,
    val: targetPoint.val,
    hourStr: targetPoint.hour,
    minuteIndex: totalMinutes,
    pointMinuteIndex: resolvePointMinuteIndex(targetPoint, totalMinutes)
  };
}
