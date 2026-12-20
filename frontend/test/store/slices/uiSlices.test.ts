import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import {
  appendActivityLines,
  buildInitialTerminalLogs,
  handleTicksActivityLogs,
} from '@/store/ui/simulationLogs';
import { setBackendGateway, MockBackendGateway } from '@/gateway';

describe('simulationLogs', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  it('falls back to the node id when a Service has no label', () => {
    const nodes = [
      { id: 'svc-no-label', type: 'Service', position: { x: 0, y: 0 }, data: {} },
    ] as Node[];

    const logs = buildInitialTerminalLogs(nodes);

    expect(logs['svc-no-label'][0]).toContain('svc/svc-no-label');
  });

  it('skips activity logs when there is no status for the tick number', () => {
    const set = vi.fn();
    const write = vi.spyOn(gateway, 'writeLog');

    handleTicksActivityLogs(0, [], set);

    expect(set).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('audits stop lines to the backend while keeping the activity feed bounded', () => {
    const set = vi.fn();
    const write = vi.spyOn(gateway, 'writeLogFields');
    const lines = ['$ kubectl delete -f k8s-manifest.yaml', 'pod/web deleted'];

    appendActivityLines(set, lines, 'budi');

    // State still updated exactly as before.
    expect(set).toHaveBeenCalledTimes(1);
    // Every lifecycle line reaches the backend audit trail with structured metadata.
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenNthCalledWith(1, 'history', 'info', lines[0], expect.objectContaining({ actor: 'budi' }));
    expect(write).toHaveBeenNthCalledWith(2, 'history', 'info', lines[1], expect.objectContaining({ actor: 'budi' }));
    // Each entry gets its own unique id.
    const ids = write.mock.calls.map((call) => call[3].id);
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('audits pod status transition lines emitted on ticks 1-3', () => {
    const set = vi.fn();
    const write = vi.spyOn(gateway, 'writeLogFields');
    const workloads = [
      { id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod' } },
    ] as Node[];

    handleTicksActivityLogs(1, workloads, set, 'budi');

    expect(set).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      'history', 'info', expect.stringContaining('web-pod'), expect.objectContaining({ actor: 'budi' }),
    );
    expect(write.mock.calls[0][2]).toContain('Pending');
  });

  it('does not audit ticks above 3', () => {
    const set = vi.fn();
    const write = vi.spyOn(gateway, 'writeLogFields');
    const workloads = [
      { id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod' } },
    ] as Node[];

    handleTicksActivityLogs(4, workloads, set);

    expect(set).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('still updates state when the audit write rejects', () => {
    vi.spyOn(gateway, 'writeLogFields').mockRejectedValue(new Error('disk full'));
    const set = vi.fn();

    expect(() => appendActivityLines(set, ['pod/web deleted'])).not.toThrow();
    expect(set).toHaveBeenCalledTimes(1);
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
