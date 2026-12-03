import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import {
  buildInitialTerminalLogs,
  handleTicksActivityLogs,
} from '@/store/slices/ui/simulationLogs';

describe('simulationLogs', () => {
  it('falls back to the node id when a Service has no label', () => {
    const nodes = [
      { id: 'svc-no-label', type: 'Service', position: { x: 0, y: 0 }, data: {} },
    ] as Node[];

    const logs = buildInitialTerminalLogs(nodes);

    expect(logs['svc-no-label'][0]).toContain('svc/svc-no-label');
  });

  it('skips activity logs when there is no status for the tick number', () => {
    const set = vi.fn();

    handleTicksActivityLogs(0, [], set);

    expect(set).not.toHaveBeenCalled();
  });
});

describe('uiIamSlice setClusterWorkerCount', () => {
  beforeEach(() => {
    useFlowStore.setState({ clusterWorkerCount: 3 });
  });

  it('falls back to one worker when the rounded count is zero', () => {
    useFlowStore.getState().setClusterWorkerCount(0);

    expect(useFlowStore.getState().clusterWorkerCount).toBe(1);
  });
});
