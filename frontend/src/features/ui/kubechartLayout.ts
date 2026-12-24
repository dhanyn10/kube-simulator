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

const isTimeHHMM = (value: string): boolean => {
  if (value.length !== 5 || value.charAt(2) !== ':') return false;
  for (let i = 0; i < value.length; i++) {
    if (i === 2) continue;
    const code = value.codePointAt(i) ?? -1;
    if (code < 48 || code > 57) return false;
  }
  return true;
};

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

interface ResolvedChartSeries {
  timeSeries: TimeSeriesPoint[];
  hourlyVals: number[];
  is24HourProfile: boolean;
}

function resolveChartSeries(
  input: TimeSeriesPoint[] | InternetProfileItem,
  intervalMinutes: number
): ResolvedChartSeries {
  if (!Array.isArray(input)) {
    return {
      timeSeries: convertProfileToTimeSeries(input, intervalMinutes),
      hourlyVals: HOURS_OF_DAY.map((h) => input.hourly?.[h] ?? input.daily?.[h] ?? 0),
      is24HourProfile: true
    };
  }
  const is24HourProfile = input.length > 0 &&
    input.every((pt) => typeof pt.time === 'string' && isTimeHHMM(pt.time));
  return { timeSeries: input, hourlyVals: [], is24HourProfile };
}

function resolveChartMaxVal(
  maxValOption: number | undefined,
  values: number[],
  hourlyVals: number[]
): number {
  if (Number.isFinite(maxValOption)) return maxValOption as number;
  let currentMax = 1000;
  for (const value of [...values, ...hourlyVals]) {
    if (value > currentMax) currentMax = value;
  }
  return Math.ceil((currentMax * 1.15) / 500) * 500;
}

function resolvePointTimeInfo(
  pt: TimeSeriesPoint,
  idx: number
): { minuteIdx: number; hourStr: string } {
  if (typeof pt.time === 'string' && pt.time.includes(':')) {
    const [h, m] = pt.time.split(':').map(Number);
    return { minuteIdx: (h || 0) * 60 + (m || 0), hourStr: pt.time };
  }
  if (typeof pt.time === 'number') {
    return { minuteIdx: pt.time, hourStr: formatMinuteToHHMM(pt.time) };
  }
  if (pt.label) {
    return { minuteIdx: idx, hourStr: pt.label };
  }
  return { minuteIdx: idx, hourStr: String(idx) };
}

interface BuildChartPointsParams {
  timeSeries: TimeSeriesPoint[];
  is24HourProfile: boolean;
  totalPoints: number;
  padLeft: number;
  padTop: number;
  chartWidth: number;
  chartHeight: number;
  minVal: number;
  maxVal: number;
}

function buildChartPoints({
  timeSeries,
  is24HourProfile,
  totalPoints,
  padLeft,
  padTop,
  chartWidth,
  chartHeight,
  minVal,
  maxVal
}: BuildChartPointsParams): ChartPoint[] {
  const range = Math.max(1, maxVal - minVal);
  return timeSeries.map((pt, idx) => {
    const { minuteIdx, hourStr } = resolvePointTimeInfo(pt, idx);
    const ratio = is24HourProfile ? minuteIdx / PROFILE_SPAN_MINUTES : idx / totalPoints;
    const value = Number.isFinite(pt.value) ? pt.value : 0;
    const x = padLeft + ratio * chartWidth;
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
}

function buildAreaPath(pathD: string, points: ChartPoint[], baselineY: number): string {
  const lastPoint = points.at(-1) || points[0];
  if (!lastPoint) return '';
  return `${pathD} L ${lastPoint.x} ${baselineY} L ${points[0].x} ${baselineY} Z`;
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

  const { timeSeries, hourlyVals, is24HourProfile } = resolveChartSeries(input, intervalMinutes);
  const values = timeSeries.map((p) => (Number.isFinite(p.value) ? p.value : 0));
  const minVal = Number.isFinite(options.minVal) ? (options.minVal as number) : 0;
  const maxVal = resolveChartMaxVal(options.maxVal, values, hourlyVals);
  const totalPoints = Math.max(1, timeSeries.length - 1);

  const points = buildChartPoints({
    timeSeries,
    is24HourProfile,
    totalPoints,
    padLeft,
    padTop,
    chartWidth,
    chartHeight,
    minVal,
    maxVal
  });

  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');
  const areaD = buildAreaPath(pathD, points, padTop + chartHeight);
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
