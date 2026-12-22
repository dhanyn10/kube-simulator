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
  [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const val = Math.round(minVal + (maxVal - minVal) * (1 - ratio));
    const y = padTop + chartHeight * ratio;
    return { val, y };
  });
