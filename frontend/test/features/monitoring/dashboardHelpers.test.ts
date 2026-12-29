import { describe, it, expect } from 'vitest';
import { extractSparkline } from '@/features/monitoring/dashboardHelpers';
import type { SimulationMetricPoint } from '@/store/types';

const point = (cpuValue: number, memoryValue: number, cpuPercent = 0, memoryPercent = 0): SimulationMetricPoint => ({
  cpuPercent,
  memoryPercent,
  cpuValue,
  memoryValue,
  cpuLimit: 1000,
  memoryLimit: 1024,
  isThrottled: false,
  isOOM: false,
});

describe('extractSparkline', () => {
  it('aggregates cluster utilization across all deployments per trailing slot', () => {
    const deployments = [
      { id: 'dep-1', label: 'api', replicas: 1 },
      { id: 'dep-2', label: 'web', replicas: 1 },
    ];
    const metrics = {
      'dep-1': [point(500, 512), point(800, 1024)],
      'dep-2': [point(500, 512), point(200, 0)],
    };

    expect(extractSparkline(deployments, metrics, 'cpuPercent')).toEqual([50, 50]);
    expect(extractSparkline(deployments, metrics, 'memoryPercent')).toEqual([50, 50]);
  });

  it('aligns shorter deployment histories by their trailing points', () => {
    const deployments = [
      { id: 'dep-1', label: 'api', replicas: 1 },
      { id: 'dep-2', label: 'web', replicas: 1 },
    ];
    const metrics = {
      'dep-1': [point(100, 0), point(300, 0), point(500, 0)],
      'dep-2': [point(100, 0), point(300, 0)],
    };
    const sparkline = extractSparkline(deployments, metrics, 'cpuPercent');
    expect(sparkline).toEqual([10, 20, 40]);
  });

  it('defaults missing deployment replicas to one when weighting sparkline points', () => {
    const deployments = [{ id: 'dep-1', label: 'api' }] as any;
    const metrics = {
      'dep-1': [point(500, 512)],
    };

    expect(extractSparkline(deployments, metrics, 'cpuPercent')).toEqual([50]);
  });

  it('falls back to raw percentages when limit values are absent', () => {
    const deployments = [{ id: 'dep-1', label: 'api', replicas: 1 }];
    const metrics = {
      'dep-1': [
        { cpuPercent: 40, memoryPercent: 60, cpuValue: 0, memoryValue: 0, cpuLimit: 0, memoryLimit: 0, isThrottled: false, isOOM: false },
      ],
    };
    expect(extractSparkline(deployments, metrics, 'cpuPercent')).toEqual([40]);
    expect(extractSparkline(deployments, metrics, 'memoryPercent')).toEqual([60]);
  });
});
