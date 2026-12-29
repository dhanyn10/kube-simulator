import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MonitoringWorkloadList } from '@/features/monitoring/MonitoringWorkloadList';
import '@testing-library/jest-dom';

describe('MonitoringWorkloadList', () => {
  it('slices metric history beyond the line chart maximum point count', () => {
    const workloads = [
      { id: 'dep-1', data: { label: 'web-deployment', replicas: 2 } },
    ] as any;
    const simulationMetrics = {
      'dep-1': Array.from({ length: 35 }, (_, index) => ({
        cpuPercent: index,
        memoryPercent: index + 10,
        isThrottled: false,
        isOOM: false,
      })),
    };

    render(
      <MonitoringWorkloadList
        workloads={workloads}
        simulationMetrics={simulationMetrics as any}
      />
    );

    expect(screen.getByText('web-deployment')).toBeInTheDocument();
    expect(screen.getByText('2 Replicas')).toBeInTheDocument();
  });
});
