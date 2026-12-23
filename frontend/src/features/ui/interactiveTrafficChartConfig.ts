import { computeYAxisTicks } from './kubechartLayout';

export const TRAFFIC_CHART_BASE_WIDTH = 680;
export const TRAFFIC_CHART_HEIGHT = 280;
export const TRAFFIC_CHART_PADDING = {
  padLeft: 45,
  padRight: 20,
  padTop: 20,
  padBottom: 30,
} as const;

export interface TrafficYAxisTick {
  val: number;
  y: number;
}

export const buildTrafficYAxisTicks = (
  minVal: number,
  maxVal: number,
  padTop: number,
  chartHeight: number
): TrafficYAxisTick[] =>
  computeYAxisTicks(minVal, maxVal, padTop, chartHeight).map(({ val, y }) => ({ val, y }));
