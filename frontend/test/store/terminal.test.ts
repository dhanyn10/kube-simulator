import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useFlowStore } from '@/store/useFlowStore';
import { MockBackendGateway, setBackendGateway } from '@/gateway';

describe('useFlowStore - Terminal Slice', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    const state = useFlowStore.getState();
    state.clearTerminalLogs();
    state.setTerminalOpen(false);
    state.setTerminalDetached(false);
    state.setTerminalActiveTab('activity');
    state.setTerminalSelectedResourceId(null);
  });

  it('sets terminal visibility correctly', () => {
    expect(useFlowStore.getState().isTerminalOpen).toBe(false);

    useFlowStore.getState().setTerminalOpen(true);
    expect(useFlowStore.getState().isTerminalOpen).toBe(true);
  });

  it('tracks detached terminal state independently of visibility', () => {
    expect(useFlowStore.getState().isTerminalDetached).toBe(false);

    useFlowStore.getState().setTerminalDetached(true);
    expect(useFlowStore.getState().isTerminalDetached).toBe(true);
    expect(useFlowStore.getState().isTerminalOpen).toBe(false);
  });

  it('updates terminal active tab correctly', () => {
    expect(useFlowStore.getState().terminalActiveTab).toBe('activity');

    useFlowStore.getState().setTerminalActiveTab('logs');
    expect(useFlowStore.getState().terminalActiveTab).toBe('logs');
  });

  it('updates terminal selected resource ID', () => {
    expect(useFlowStore.getState().terminalSelectedResourceId).toBeNull();

    useFlowStore.getState().setTerminalSelectedResourceId('node-1');
    expect(useFlowStore.getState().terminalSelectedResourceId).toBe('node-1');
  });

  it('tracks quick-connect target and safely updates empty command history', () => {
    useFlowStore.getState().setQuickConnectTargetNodeId('pod-quick');
    expect(useFlowStore.getState().quickConnectTargetNodeId).toBe('pod-quick');

    useFlowStore.setState({ terminalCommandHistory: [] });
    const before = useFlowStore.getState().terminalCommandHistory;
    useFlowStore.getState().setLatestTerminalCommandStatus('success');
    expect(useFlowStore.getState().terminalCommandHistory).toBe(before);
  });

  it('keeps terminal logs when the audit write rejects', async () => {
    const write = vi.spyOn(gateway, 'writeLogFields').mockRejectedValue(new Error('audit offline'));

    useFlowStore.getState().addTerminalLog('pod-reject', 'line kept in memory');
    await Promise.resolve();
    await Promise.resolve();

    expect(write).toHaveBeenCalledTimes(1);
    expect(useFlowStore.getState().terminalLogs['pod-reject']).toEqual(['line kept in memory']);
  });

  it('adds activity logs and caps length', () => {
    expect(useFlowStore.getState().activityLogs).toEqual([]);

    useFlowStore.getState().addActivityLog('Running kubectl get pods');
    expect(useFlowStore.getState().activityLogs).toEqual(['Running kubectl get pods']);

    // Test capping
    for (let i = 0; i < 210; i++) {
      useFlowStore.getState().addActivityLog(`Log ${i}`);
    }
    expect(useFlowStore.getState().activityLogs).toHaveLength(200);
  });

  it('adds terminal workload logs', () => {
    expect(useFlowStore.getState().terminalLogs['pod-1']).toBeUndefined();

    useFlowStore.getState().addTerminalLog('pod-1', 'Server started');
    expect(useFlowStore.getState().terminalLogs['pod-1']).toEqual(['Server started']);

    useFlowStore.getState().addTerminalLog('pod-1', 'Traffic incoming');
    expect(useFlowStore.getState().terminalLogs['pod-1']).toEqual(['Server started', 'Traffic incoming']);
  });

  it('audits each terminal log with resource id, actor, and a unique event id', () => {
    useFlowStore.setState({ activeIdentity: 'budi' });
    const write = vi.spyOn(gateway, 'writeLogFields');

    useFlowStore.getState().addTerminalLog('pod-1', 'Server started');
    useFlowStore.getState().addTerminalLog('pod-1', 'Traffic incoming');

    expect(write).toHaveBeenCalledTimes(2);
    const first = write.mock.calls[0][3];
    const second = write.mock.calls[1][3];
    expect(first).toEqual(expect.objectContaining({ actor: 'budi', resourceId: 'pod-1' }));
    expect(second).toEqual(expect.objectContaining({ actor: 'budi', resourceId: 'pod-1' }));
    expect(first.id).toBeTruthy();
    expect(first.id).not.toBe(second.id);
  });

  it('audits activity logs with actor and a unique event id', () => {
    useFlowStore.setState({ activeIdentity: 'sari' });
    const write = vi.spyOn(gateway, 'writeLogFields');

    useFlowStore.getState().addActivityLog('Running kubectl get pods');

    expect(write).toHaveBeenCalledTimes(1);
    const [category, level, message, fields] = write.mock.calls[0];
    expect(category).toBe('history');
    expect(level).toBe('info');
    expect(message).toBe('Running kubectl get pods');
    expect(fields).toEqual(expect.objectContaining({ actor: 'sari' }));
    expect(fields.id).toBeTruthy();
  });
});
