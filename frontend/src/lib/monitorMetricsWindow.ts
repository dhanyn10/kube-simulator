import { getMetricSeriesRing } from './metricSeriesRing';

/**
 * Upper bound for metric points sent to the detached System Monitor.
 * In-memory storage keeps two 24h cycles (2880); IPC only ships the requested 1440.
 */
export const MONITOR_METRIC_WINDOW = 1440;

/**
 * Returns a ring-window view of each deployment's metric series.
 * Series already within the window are passed through without copying.
 */
export const compactMonitorMetrics = <T>(
  metrics: Record<string, T[]>,
): Record<string, T[]> => {
  const compact: Record<string, T[]> = {};
  for (const [id, points] of Object.entries(metrics)) {
    const ring = getMetricSeriesRing(points);
    if (ring) {
      compact[id] = ring.sampleLast(MONITOR_METRIC_WINDOW) as T[];
    } else {
      compact[id] = points.length > MONITOR_METRIC_WINDOW
        ? points.slice(-MONITOR_METRIC_WINDOW)
        : points;
    }
  }
  return compact;
};
