import { describe, it, expect } from 'vitest';
import { compactMonitorMetrics, MONITOR_METRIC_WINDOW } from '@/lib/monitorMetricsWindow';

describe('compactMonitorMetrics', () => {
  it('passes short series through without copying', () => {
    const series = [{ cpuPercent: 10 }];
    const compact = compactMonitorMetrics({ dep: series });
    expect(compact.dep).toBe(series);
  });

  it('keeps only the latest 1440 points for long series', () => {
    const points = Array.from({ length: MONITOR_METRIC_WINDOW + 240 }, (_, i) => ({
      cpuPercent: i,
    }));
    const compact = compactMonitorMetrics({ dep: points });
    expect(compact.dep).toHaveLength(MONITOR_METRIC_WINDOW);
    expect(compact.dep[0].cpuPercent).toBe(240);
    expect(compact.dep.at(-1)?.cpuPercent).toBe(MONITOR_METRIC_WINDOW + 239);
  });
});
