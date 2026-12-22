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
  return tickRatios.map((ratio) => {
    const val = Math.round(minVal + (maxVal - minVal) * (1 - ratio));
    const y = padTop + chartHeight * ratio;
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
  const chartWidth = options.width - padLeft - padRight;
  const chartHeight = options.height - padTop - padBottom;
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

  const values = timeSeries.map((p) => p.value);
  const minVal = options.minVal ?? 0;

  let maxVal = options.maxVal;
  if (maxVal === undefined) {
    const currentMax = Math.max(...values, ...hourlyVals, 1000);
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

    const x = padLeft + ratio * chartWidth;
    const range = Math.max(1, maxVal - minVal);
    const y = padTop + chartHeight - ((pt.value - minVal) / range) * chartHeight;

    return {
      x,
      y,
      val: pt.value,
      hour: hourStr,
      minuteIdx,
      rawTime: pt.time
    };
  });

  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  const lastPoint = points.at(-1) || points[0];
  const areaD = `${pathD} L ${lastPoint.x} ${padTop + chartHeight} L ${points[0].x} ${padTop + chartHeight} Z`;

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

/**
 * Generates evenly spaced profile chart points across the configured interval span.
 *
 * @param intervalMinutes - Interval step size in minutes.
 * @returns Array of generated profile points.
 */
export function generateProfileIntervalPoints(
  profile: InternetProfileItem,
  intervalMinutes: number,
  width: number,
  height: number,
  padding?: ChartPadding
): {
  intervalPoints: Array<{ x: number; y: number; val: number; hour: string; minuteIdx: number }>;
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
};
/**
 * Generates evenly spaced profile chart points across the configured interval span.
 *
 * @param intervalMinutes - Interval step size in minutes.
 * @returns Array of generated profile points.
 */
export function generateProfileIntervalPoints(
  profile: InternetProfileItem,
  intervalMinutes: number,
  width: number,
  height: number,
  padLeftOrPadding?: ChartPadding | number,
  ...restPads: number[]
) {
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

/**
 * Computes chart series data from a traffic/resource profile and selected time interval.
 */
export function calculateProfileChartData(
  profile: InternetProfileItem,
  width: number,
  height: number,
  padding?: ChartPadding,
  intervalMinutes?: number
): {
  values: number[];
  points: Array<{ x: number; y: number; val: number; hour: string; minuteIdx: number }>;
  pathD: string;
  areaD: string;
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
};
/**
 * Computes chart series data from a traffic/resource profile and selected time interval.
 */
export function calculateProfileChartData(
  profile: InternetProfileItem,
  width: number,
  height: number,
  padLeft: number,
  padRight: number,
  padTop: number,
  padBottom: number
): {
  values: number[];
  points: Array<{ x: number; y: number; val: number; hour: string; minuteIdx: number }>;
  pathD: string;
  areaD: string;
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
};
/**
 * Computes chart series data from a traffic/resource profile and selected time interval.
 */
export function calculateProfileChartData(
  profile: InternetProfileItem,
  width: number,
  height: number,
  padLeftOrPadding?: ChartPadding | number,
  ...restArgs: number[]
) {
  const pads = resolvePadding(padLeftOrPadding, restArgs);
  const intervalMinutes = typeof padLeftOrPadding === 'object' && padLeftOrPadding !== null
    ? (restArgs[0] ?? 60)
    : (restArgs[3] ?? 60);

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
