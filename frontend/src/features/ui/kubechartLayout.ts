import type {
  ChartLayoutResult,
  ChartOptions,
  ChartPadding,
  ChartPoint,
  InternetProfileItem,
  TimeSeriesPoint,
  YAxisTick,
} from './kubechartTypes';
import {
  HOURS_OF_DAY,
  PROFILE_SPAN_MINUTES,
  formatMinuteToHHMM,
  resolvePadding,
} from './kubechartCore';
import { convertProfileToTimeSeries } from './kubechartProfile';

/**
 * Calculates Y-axis tick values and Y positions for a given value range and chart dimensions.
 */
export function computeYAxisTicks(
  minVal: number,
  maxVal: number,
  padTop: number,
  chartHeight: number,
  tickRatios: number[] = [0, 0.25, 0.5, 0.75, 1]
): YAxisTick[] {
  const safeMin = Number.isFinite(minVal) ? minVal : 0;
  const safeMax = Number.isFinite(maxVal) ? maxVal : safeMin;
  const safePadTop = Number.isFinite(padTop) ? padTop : 0;
  const safeHeight = Number.isFinite(chartHeight) ? chartHeight : 0;
  return tickRatios.map((ratio) => {
    const val = Math.round(safeMin + (safeMax - safeMin) * (1 - ratio));
    const y = safePadTop + safeHeight * ratio;
    const label = val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val);
    return { val, y, label };
  });
}

/**
 * Universal Core Engine: Computes complete chart layout, SVG paths, and points from generic input or profile item.
 */
export function computeChartLayout(
  input: TimeSeriesPoint[] | InternetProfileItem,
  options: ChartOptions
): ChartLayoutResult {
  const { padLeft, padRight, padTop, padBottom } = resolvePadding(options.padding);
  const safeWidth = Number.isFinite(options.width) ? options.width : 0;
  const safeHeight = Number.isFinite(options.height) ? options.height : 0;
  const chartWidth = Math.max(0, safeWidth - padLeft - padRight);
  const chartHeight = Math.max(0, safeHeight - padTop - padBottom);
  const intervalMinutes = options.intervalMinutes ?? 60;

  let timeSeries: TimeSeriesPoint[];
  let hourlyVals: number[] = [];
  let is24HourProfile = false;

  if (Array.isArray(input)) {
    timeSeries = input;
    is24HourProfile = timeSeries.length > 0 && timeSeries.every((pt) => typeof pt.time === 'string' && /^\d{2}:\d{2}$/.test(pt.time));
  } else {
    timeSeries = convertProfileToTimeSeries(input, intervalMinutes);
    hourlyVals = HOURS_OF_DAY.map((h) => input.hourly?.[h] ?? input.daily?.[h] ?? 0);
    is24HourProfile = true;
  }

  const maxValInput = options.maxVal;
  const values = timeSeries.map((p) => (Number.isFinite(p.value) ? p.value : 0));
  const minVal = Number.isFinite(options.minVal) ? (options.minVal as number) : 0;

  let maxVal = Number.isFinite(maxValInput) ? maxValInput : undefined;
  if (maxVal === undefined) {
    let currentMax = 1000;
    for (const value of values) {
      if (value > currentMax) currentMax = value;
    }
    for (const value of hourlyVals) {
      if (value > currentMax) currentMax = value;
    }
    maxVal = Math.ceil((currentMax * 1.15) / 500) * 500;
  }

  const totalPoints = Math.max(1, timeSeries.length - 1);

  const points: ChartPoint[] = timeSeries.map((pt, idx) => {
    let minuteIdx = 0;
    let hourStr: string;

    if (typeof pt.time === 'string' && pt.time.includes(':')) {
      const [h, m] = pt.time.split(':').map(Number);
      minuteIdx = (h || 0) * 60 + (m || 0);
      hourStr = pt.time;
    } else if (typeof pt.time === 'number') {
      minuteIdx = pt.time;
      hourStr = formatMinuteToHHMM(minuteIdx);
    } else if (pt.label) {
      hourStr = pt.label;
      minuteIdx = idx;
    } else {
      minuteIdx = idx;
      hourStr = String(idx);
    }

    const ratio = is24HourProfile
      ? minuteIdx / PROFILE_SPAN_MINUTES
      : idx / totalPoints;

    const value = Number.isFinite(pt.value) ? pt.value : 0;
    const x = padLeft + ratio * chartWidth;
    const range = Math.max(1, maxVal - minVal);
    const y = padTop + chartHeight - ((value - minVal) / range) * chartHeight;

    return {
      x,
      y,
      val: value,
      hour: hourStr,
      minuteIdx,
      rawTime: pt.time
    };
  });

  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  const lastPoint = points.at(-1) || points[0];
  const baselineY = padTop + chartHeight;
  const areaD = lastPoint
    ? `${pathD} L ${lastPoint.x} ${baselineY} L ${points[0].x} ${baselineY} Z`
    : '';

  const yTicks = computeYAxisTicks(minVal, maxVal, padTop, chartHeight);

  return {
    points,
    values,
    pathD,
    areaD,
    minVal,
    maxVal,
    chartWidth,
    chartHeight,
    yTicks,
    padLeft,
    padRight,
    padTop,
    padBottom
  };
}

export interface ProfileChartSeriesData {
  values: number[];
  points: ChartPoint[];
  pathD: string;
  areaD: string;
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
}

/**
 * Generates evenly spaced profile chart points across the configured interval span.
 * Accepts either a `ChartPadding` object or numeric padLeft/padRight/padTop/padBottom arguments.
 */
export function generateProfileIntervalPoints(
  profile: InternetProfileItem,
  intervalMinutes: number,
  width: number,
  height: number,
  padLeftOrPadding?: ChartPadding | number,
  ...restPads: number[]
): {
  intervalPoints: ChartPoint[];
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
} {
  const pads = resolvePadding(padLeftOrPadding, restPads);
  const layout = computeChartLayout(profile, {
    width,
    height,
    padding: pads,
    intervalMinutes
  });

  return {
    intervalPoints: layout.points,
    minVal: layout.minVal,
    maxVal: layout.maxVal,
    chartWidth: layout.chartWidth,
    chartHeight: layout.chartHeight
  };
}

function resolveProfileChartArgs(
  paddingOrPadLeft: ChartPadding | number | undefined,
  restArgs: number[]
): { pads: ReturnType<typeof resolvePadding>; intervalMinutes: number } {
  if (typeof paddingOrPadLeft === 'number') {
    return {
      pads: resolvePadding(paddingOrPadLeft, restArgs.slice(0, 3)),
      intervalMinutes: restArgs[3] ?? 60
    };
  }
  return {
    pads: resolvePadding(paddingOrPadLeft ?? {}, []),
    intervalMinutes: restArgs[0] ?? 60
  };
}

/**
 * Computes chart series data from a traffic/resource profile and selected time interval.
 * Accepts a `ChartPadding` object (optionally followed by intervalMinutes) or
 * positional padding numbers (optionally followed by intervalMinutes).
 */
export function calculateProfileChartData(
  profile: InternetProfileItem,
  width: number,
  height: number,
  paddingOrPadLeft?: ChartPadding | number,
  ...restArgs: number[]
): ProfileChartSeriesData {
  const { pads, intervalMinutes } = resolveProfileChartArgs(paddingOrPadLeft, restArgs);

  const layout = computeChartLayout(profile, {
    width,
    height,
    padding: pads,
    intervalMinutes
  });

  return {
    values: layout.values,
    points: layout.points,
    pathD: layout.pathD,
    areaD: layout.areaD,
    minVal: layout.minVal,
    maxVal: layout.maxVal,
    chartWidth: layout.chartWidth,
    chartHeight: layout.chartHeight
  };
}
