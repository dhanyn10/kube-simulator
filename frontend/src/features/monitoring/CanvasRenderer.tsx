import { useRef, useEffect, memo } from 'react';

export interface CanvasSeriesItem {
  id: string;
  color: string;
  data: number[] | Float32Array;
  isArea?: boolean;
  isStepped?: boolean;
  lineWidth?: number;
}

interface SystemMonitorCanvasRendererProps {
  series: CanvasSeriesItem[];
  maxVal: number;
  capacity?: number;
}

/**
 * Converts a hex color string (3 or 6 digits, with or without '#') to an rgba string
 * with the given alpha channel.
 */
export const hexToRgba = (hex: string, alpha: number): string => {
  let normalizedHex = hex.replace('#', '');
  if (normalizedHex.length === 3) {
    normalizedHex = `${normalizedHex[0]}${normalizedHex[0]}${normalizedHex[1]}${normalizedHex[1]}${normalizedHex[2]}${normalizedHex[2]}`;
  }
  const hexValue = Number.parseInt(normalizedHex, 16);
  if (Number.isNaN(hexValue)) return `rgba(59, 130, 246, ${alpha})`;
  const redChannel = (hexValue >> 16) & 255;
  const greenChannel = (hexValue >> 8) & 255;
  const blueChannel = hexValue & 255;
  return `rgba(${redChannel}, ${greenChannel}, ${blueChannel}, ${alpha})`;
};

interface CanvasPoint {
  x: number;
  y: number;
  prevY: number;
  gap: boolean;
}

const computeVisibleSeriesPoints = (
  data: number[] | Float32Array,
  width: number,
  height: number,
  effectiveCapacity: number,
  heightScale: number,
  safeMax: number
): CanvasPoint[] => {
  const count = data.length;
  if (count === 0) return [];

  const visibleData = count > effectiveCapacity ? data.slice(-effectiveCapacity) : data;
  const visibleCount = visibleData.length;
  const stepX = width / Math.max(1, effectiveCapacity - 1);
  const points: CanvasPoint[] = [];
  let lastFiniteValue: number | null = null;

  for (let i = 0; i < visibleCount; i++) {
    const x = Math.max(0, Math.round(width - (visibleCount - 1 - i) * stepX));
    const rawValue = visibleData[i];
    if (!Number.isFinite(rawValue)) {
      points.push({ x, y: 0, prevY: 0, gap: true });
      continue;
    }
    const safeVal = Math.min(safeMax, Math.max(0, rawValue));
    const prevRaw = lastFiniteValue ?? rawValue;
    const safePrev = Math.min(safeMax, Math.max(0, prevRaw));
    points.push({
      x,
      y: Math.round(height - safeVal * heightScale),
      prevY: Math.round(height - safePrev * heightScale),
      gap: false,
    });
    lastFiniteValue = rawValue;
  }

  return points;
};

const fillSeriesArea = (
  ctx: CanvasRenderingContext2D,
  color: string,
  points: CanvasPoint[],
  height: number
) => {
  let segment: CanvasPoint[] = [];
  const drawSegment = (segmentPoints: CanvasPoint[]) => {
    if (segmentPoints.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(segmentPoints[0].x, height);
    for (const pt of segmentPoints) {
      ctx.lineTo(pt.x, pt.y);
    }
    const lastPoint = segmentPoints.at(-1)!;
    ctx.lineTo(lastPoint.x, height);
    ctx.closePath();
    ctx.fill();
  };

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, hexToRgba(color, 0.22));
  grad.addColorStop(1, hexToRgba(color, 0.02));
  ctx.fillStyle = grad;

  for (const pt of points) {
    if (pt.gap) {
      drawSegment(segment);
      segment = [];
      continue;
    }
    segment.push(pt);
  }
  drawSegment(segment);
};

const strokeSeriesLine = (
  ctx: CanvasRenderingContext2D,
  s: CanvasSeriesItem,
  points: CanvasPoint[]
) => {
  ctx.beginPath();
  let started = false;
  let previousY: number | null = null;

  for (const pt of points) {
    if (pt.gap) {
      started = false;
      previousY = null;
      continue;
    }
    if (!started) {
      ctx.moveTo(pt.x, pt.y);
      started = true;
      previousY = pt.y;
      continue;
    }
    if (s.isStepped && previousY !== null) {
      ctx.lineTo(pt.x, previousY);
    }
    ctx.lineTo(pt.x, pt.y);
    previousY = pt.y;
  }

  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.lineWidth || 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
};

/**
 * Renders the series (with capacity truncation) onto the 2D canvas context
 * and draws a translucent shadow area for each series line.
 *
 * @param ctx - 2D canvas context.
 * @param width - Canvas width (px).
 * @param height - Canvas height (px).
 * @param seriesList - Series to render.
 * @param maxVal - Current maximum Y value for scaling.
 * @param capacity - Optional points-per-line cap (`slice(-capacity)`).
 */
export const renderCanvasSeries = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seriesList: CanvasSeriesItem[],
  maxVal: number,
  capacity?: number
) => {
  ctx.clearRect(0, 0, width, height);

  const safeMax = Math.max(1, maxVal);
  const heightScale = (height - 10) / safeMax;
  const effectiveCapacity = Math.max(1, capacity || 12);

  for (const s of seriesList) {
    const points = computeVisibleSeriesPoints(s.data, width, height, effectiveCapacity, heightScale, safeMax);
    if (points.length === 0) continue;

    if (s.isArea) {
      fillSeriesArea(ctx, s.color, points, height);
    }
    strokeSeriesLine(ctx, s, points);
  }
};

/**
 * Canvas renderer for the system-monitor chart (delegates to `renderCanvasSeries`).
 */
export const SystemMonitorCanvasRenderer = memo(({
  series,
  maxVal,
  capacity,
}: SystemMonitorCanvasRendererProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = globalThis.devicePixelRatio || 1;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const displayWidth = Math.round(rect.width) || 500;
      const displayHeight = Math.round(rect.height) || 140;

      const targetWidth = Math.round(displayWidth * dpr);
      const targetHeight = Math.round(displayHeight * dpr);
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      renderCanvasSeries(ctx, displayWidth, displayHeight, series, maxVal, capacity);
      ctx.restore();
    };

    render();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        render();
      });
      observer.observe(canvas);
    }

    return () => {
      if (observer) observer.disconnect();
    };
  }, [series, maxVal, capacity]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="system-monitor-canvas"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
});
