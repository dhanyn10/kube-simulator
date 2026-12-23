import type { ProfileHoverData } from './kubechartTypes';
import {
  HOURS_OF_DAY,
  MINUTES_IN_DAY,
  PROFILE_SPAN_MINUTES,
  parseMinuteKey,
} from './kubechartCore';

const toFinite = (value: number, fallback = 0): number =>
  Number.isFinite(value) ? value : fallback;

/**
 * Calculates dynamic label step stride so time labels on the X-axis adapt cleanly
 * based on chart pixel width and interval density without crowding or colliding.
 */
export function calculateDynamicLabelStep(
  chartWidth: number,
  totalPoints: number,
  minSpacingPx: number = 50
): number {
  if (!Number.isFinite(chartWidth) || !Number.isFinite(totalPoints) || totalPoints <= 1 || chartWidth <= 0) {
    return 1;
  }
  const pixelsPerPoint = chartWidth / (totalPoints - 1);
  if (!Number.isFinite(pixelsPerPoint) || pixelsPerPoint <= 0) return 1;
  return Math.max(1, Math.ceil(toFinite(minSpacingPx, 50) / pixelsPerPoint));
}

function calculateChartRatioFromX(
  mouseX: number,
  rectWidth: number,
  width: number,
  padLeft: number,
  padRight: number,
  chartWidth: number
): number {
  if (!Number.isFinite(chartWidth) || chartWidth <= 0) return 0;
  const safeRectWidth = Number.isFinite(rectWidth) && rectWidth > 0 ? rectWidth : 1;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const safePadLeft = toFinite(padLeft);
  const safePadRight = toFinite(padRight);
  const relativeX = (toFinite(mouseX) / safeRectWidth) * safeWidth;
  const clampedX = Math.max(safePadLeft, Math.min(safeWidth - safePadRight, relativeX));
  return Math.min(1, Math.max(0, (clampedX - safePadLeft) / chartWidth));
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
  return Math.min(MINUTES_IN_DAY - 1, Math.max(0, Math.round(ratio * PROFILE_SPAN_MINUTES)));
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
  const safeMax = toFinite(maxVal, 0);
  const safeMin = toFinite(minVal, 0);
  const safePadTop = toFinite(padTop, 0);
  const safeChartHeight = Number.isFinite(chartHeight) && chartHeight > 0 ? chartHeight : 0;
  const safeRectHeight = Number.isFinite(rectHeight) && rectHeight > 0 ? rectHeight : 0;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0;
  const lowerBound = Math.min(10, safeMax);
  if (safeChartHeight <= 0 || safeRectHeight <= 0 || safeHeight <= 0 || !Number.isFinite(clientY)) {
    return lowerBound;
  }

  const svgY = (clientY / safeRectHeight) * safeHeight;
  const clampedY = Math.max(safePadTop, Math.min(safePadTop + safeChartHeight, svgY));
  const ratio = (safePadTop + safeChartHeight - clampedY) / safeChartHeight;
  const calculatedVal = Math.round(safeMin + ratio * (safeMax - safeMin));
  return Math.max(lowerBound, Math.min(safeMax, calculatedVal));
}

function resolvePointMinuteIndex(point: { hour: string; minuteIdx?: number }, fallback: number): number {
  if (typeof point.minuteIdx === 'number' && Number.isFinite(point.minuteIdx)) {
    return point.minuteIdx;
  }
  return parseMinuteKey(point.hour) ?? fallback;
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
    !Number.isFinite(relativeX) ||
    !Number.isFinite(relativeY) ||
    relativeX < 0 ||
    relativeX > rectWidth ||
    relativeY < 0 ||
    relativeY > rectHeight ||
    !Number.isFinite(rectWidth) ||
    !Number.isFinite(rectHeight) ||
    !Number.isFinite(chartWidth) ||
    rectWidth <= 0 ||
    rectHeight <= 0 ||
    chartWidth <= 0 ||
    !points ||
    points.length === 0
  ) {
    return null;
  }

  const ratio = Math.max(0, Math.min(1, relativeX / rectWidth));
  const cursorSvgX = toFinite(padLeft) + ratio * chartWidth;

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
