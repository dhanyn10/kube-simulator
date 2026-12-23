/**
 * Upper bound for metric points sent to the detached System Monitor.
 * One point per simulated minute keeps a full 24-hour cycle (1440 minutes)
 * available for the 1h chart without shipping the 2880-point storage window.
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
    compact[id] = points.length > MONITOR_METRIC_WINDOW
      ? points.slice(-MONITOR_METRIC_WINDOW)
      : points;
  }
  return compact;
};
