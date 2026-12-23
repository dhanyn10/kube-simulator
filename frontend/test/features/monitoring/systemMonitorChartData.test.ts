import { describe, it, expect } from 'vitest';
import type { SimulationMetricPoint } from '@/store/types';
import {
  buildNetworkPanelData,
  buildReplicasPanelData,
  buildSystemMonitorChartData,
  buildTimeSeriesPanelData,
} from '@/features/monitoring/systemMonitorChartData';

const point = (minuteIndex: number, cpuPercent: number): SimulationMetricPoint => ({
  cpuPercent,
  memoryPercent: 40,
  cpuValue: cpuPercent * 10,
  memoryValue: 400,
  cpuLimit: 1000,
  memoryLimit: 1024,
  isThrottled: false,
  isOOM: false,
  trafficRpm: 100,
  latencyMs: 10,
  replicas: 2,
  minuteIndex,
  tickIndex: minuteIndex,
});

describe('systemMonitorChartData', () => {
  it('computes time series stats from the aggregated display window', () => {
    const deployments = [{ id: 'dep-1', label: 'api', replicas: 2 }];
    // Old spike outside the 12 x 5m = 60 minute window must not keep the scale inflated.
    const metrics = {
      'dep-1': [
        point(0, 500),
        ...Array.from({ length: 13 }, (_, i) => point((i + 1) * 5, 20 + i)),
      ],
    };

    const data = buildTimeSeriesPanelData(deployments, metrics, 'cpuPercent', '5m', 100);
    expect(data.dynamicMax).toBe(100);
    expect(data.series[0].current).toBe(32);
    expect(data.series[0].max).toBe(32);
  });

  it('builds network and replica panel data with windowed scaling', () => {
    const deployments = [{ id: 'dep-1', label: 'api', replicas: 2 }];
    const metrics = {
      'dep-1': [point(0, 20), point(1, 30)],
    };

    const network = buildNetworkPanelData(deployments, metrics, '1h');
    expect(network.currentTrafficRpm).toBe(100);
    expect(network.dynamicMaxRpm).toBeGreaterThanOrEqual(100);

    const replicas = buildReplicasPanelData(deployments, metrics, '1h');
    expect(replicas.series[0].current).toBe(2);
    expect(replicas.dynamicMaxReplicas).toBeGreaterThanOrEqual(5);
  });

  it('builds all four panels in one bundle', () => {
    const deployments = [{ id: 'dep-1', label: 'api', replicas: 2 }];
    const metrics = { 'dep-1': [point(0, 30)] };
    const bundle = buildSystemMonitorChartData(metrics, deployments, '1h');
    expect(bundle.cpu.series).toHaveLength(1);
    expect(bundle.memory.series).toHaveLength(1);
    expect(bundle.network.trafficData.length).toBeGreaterThan(0);
    expect(bundle.replicas.series).toHaveLength(1);
  });
});
