/** A named internet traffic profile with hourly (and optional daily) samples. */
export interface InternetProfileItem {
  name: string;
  hourly: Record<string, number>;
  daily?: Record<string, number>;
  timestamp?: number;
}

/** Hover state captured when the pointer is over a chart point. */
export interface ProfileHoverData {
  x: number;
  y: number;
  val: number;
  hourStr: string;
  minuteIndex: number;
  /** Minute-of-day of the snapped data point (used for active-point matching). */
  pointMinuteIndex: number;
  refKey?: string;
}

/** Optional per-side padding used when rendering a chart. */
export interface ChartPadding {
  padLeft?: number;
  padRight?: number;
  padTop?: number;
  padBottom?: number;
}

/** A single timestamp/value pair accepted by the time-series chart helper. */
export interface TimeSeriesPoint {
  time: string | number;
  value: number;
  label?: string;
}

/** Dimensions and scaling options for rendering a time-series chart. */
export interface ChartOptions {
  width: number;
  height: number;
  padding?: ChartPadding | number;
  intervalMinutes?: number;
  minVal?: number;
  maxVal?: number;
}

/** A computed chart point with domain values and pixel coordinates. */
export interface ChartPoint {
  x: number;
  y: number;
  val: number;
  hour: string;
  minuteIdx: number;
  rawTime?: string | number;
}

/** A rendered Y-axis tick with its domain value and pixel position. */
export interface YAxisTick {
  val: number;
  y: number;
  label: string;
}

/** Computed geometry for drawing the chart path, area, and axes. */
export interface ChartLayoutResult {
  points: ChartPoint[];
  values: number[];
  pathD: string;
  areaD: string;
  minVal: number;
  maxVal: number;
  chartWidth: number;
  chartHeight: number;
  yTicks: YAxisTick[];
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
}
