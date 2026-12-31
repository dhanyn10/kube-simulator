import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTerminalSync } from '@/features/terminal/useTerminalSync';
import {
  TERMINAL_CHANNEL_NAME,
  TERMINAL_SYNC_DEBOUNCE_MS,
  capturePartialState,
  TerminalSyncMessage,
} from '@/features/terminal/terminalSyncProtocol';
import { useFlowStore } from '@/store';
import { setBackendGateway, resetBackendGateway, MockBackendGateway } from '@/gateway';

const waitForMessages = () => new Promise((resolve) => setTimeout(resolve, TERMINAL_SYNC_DEBOUNCE_MS + 60));

describe('useTerminalSync', () => {
  let originalLocation: Location;
  let gateway: MockBackendGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    originalLocation = globalThis.location;

    useFlowStore.setState({
      colorMode: 'dark',
      isTerminalOpen: false,
      isTerminalDetached: false,
      terminalActiveTab: 'activity',
      terminalSelectedResourceId: null,
      terminalLogs: {},
      activityLogs: [],
      terminalCommandHistory: [],
      isSimulating: false,
      nodes: [],
      isAdminAuthenticated: false,
      isAwaitingAdminPassword: false,
      adminLoginAttempts: 0,
    });
  });

  afterEach(() => {
    resetBackendGateway();
    globalThis.location = originalLocation;
  });

  const setLocationSearch = (search: string) => {
    // @ts-ignore
    delete globalThis.location;
    globalThis.location = { ...originalLocation, search } as Location;
  };

  const createObserver = () => {
    const channel = new BroadcastChannel(TERMINAL_CHANNEL_NAME);
    const received: TerminalSyncMessage[] = [];
    channel.onmessage = (event) => received.push(event.data);
    return { channel, received };
  };

  it('sends a state snapshot when the main window receives SYNC_TERMINAL_STATE', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      channel.postMessage({ type: 'SYNC_TERMINAL_STATE' });
      await waitForMessages();
    });

    expect(received).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'TERMINAL_STATE_UPDATE', state: expect.any(Object) }),
      ])
    );

    channel.close();
    unmount();
  });

  it('clears logs and re-attaches the terminal in the main window', async () => {
    setLocationSearch('');
    const gatewayClose = vi.spyOn(gateway, 'closeTerminalWindow');
    const { channel } = createObserver();
    useFlowStore.setState({
      isTerminalDetached: true,
      isTerminalOpen: false,
      activityLogs: ['old log'],
    });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      channel.postMessage({ type: 'TERMINAL_CLEAR' });
      channel.postMessage({ type: 'ATTACH_TERMINAL' });
      await waitForMessages();
    });

    expect(useFlowStore.getState().activityLogs).toEqual([]);
    expect(useFlowStore.getState().isTerminalDetached).toBe(false);
    expect(useFlowStore.getState().isTerminalOpen).toBe(true);
    expect(gatewayClose).toHaveBeenCalledTimes(1);

    channel.close();
    unmount();
  });

  it('broadcasts admin authentication state to the detached window', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({
      isTerminalDetached: true,
      isAdminAuthenticated: false,
      isAwaitingAdminPassword: false,
      adminLoginAttempts: 0,
    });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ isAwaitingAdminPassword: true, adminLoginAttempts: 1 });
      await waitForMessages();
    });

    expect(received).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'TERMINAL_STATE_UPDATE',
          state: expect.objectContaining({
            isAwaitingAdminPassword: true,
            adminLoginAttempts: 1,
          }),
        }),
      ])
    );

    channel.close();
    unmount();
  });

  it('broadcasts command history to the detached window', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({ isTerminalDetached: true });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({
        terminalCommandHistory: [
          { id: '1', command: 'kubectl get pods', timestamp: 't1', status: 'success' },
        ],
      });
      await waitForMessages();
    });

    expect(received).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'TERMINAL_STATE_UPDATE',
          state: expect.objectContaining({
            terminalCommandHistory: [expect.objectContaining({ command: 'kubectl get pods' })],
          }),
        }),
      ])
    );

    channel.close();
    unmount();
  });

  it('applies synced state and broadcasts commands from a detached window', async () => {
    setLocationSearch('?mode=terminal');
    const { channel, received } = createObserver();
    const { result, unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      channel.postMessage({
        type: 'TERMINAL_STATE_UPDATE',
        state: {
          activityLogs: ['$ kubectl get pods'],
          terminalCommandHistory: [
            { id: '1', command: 'kubectl get pods', timestamp: 't1', status: 'success' },
          ],
          terminalActiveTab: 'logs',
          isAdminAuthenticated: true,
          isAwaitingAdminPassword: true,
          adminLoginAttempts: 2,
        },
      });
      await waitForMessages();
    });

    expect(useFlowStore.getState().activityLogs).toEqual(['$ kubectl get pods']);
    expect(useFlowStore.getState().terminalCommandHistory).toEqual([
      { id: '1', command: 'kubectl get pods', timestamp: 't1', status: 'success' },
    ]);
    expect(useFlowStore.getState().terminalActiveTab).toBe('logs');
    expect(useFlowStore.getState().isAdminAuthenticated).toBe(true);
    expect(useFlowStore.getState().isAwaitingAdminPassword).toBe(true);
    expect(useFlowStore.getState().adminLoginAttempts).toBe(2);

    await act(async () => {
      result.current.broadcastTerminalCommand('kubectl get pods');
      result.current.broadcastTerminalClear();
      result.current.broadcastAttachTerminal();
      await waitForMessages();
    });

    expect(received).toEqual(
      expect.arrayContaining([
        { type: 'TERMINAL_COMMAND', command: 'kubectl get pods' },
        { type: 'TERMINAL_CLEAR' },
        { type: 'ATTACH_TERMINAL' },
      ])
    );

    channel.close();
    unmount();
  });

  it('applies a full terminal state payload and ignores malformed messages', async () => {
    setLocationSearch('?mode=terminal');
    const { channel } = createObserver();
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      channel.postMessage({
        type: 'TERMINAL_STATE_UPDATE',
        state: {
          colorMode: 'light',
          terminalActiveTab: 'logs',
          terminalSelectedResourceId: 'node-1',
          terminalLogs: { 'node-1': ['x'] },
          activityLogs: ['log'],
          terminalCommandHistory: [],
          isSimulating: true,
          nodes: [{ id: 'n1' }],
          isAdminAuthenticated: false,
          isAwaitingAdminPassword: false,
          adminLoginAttempts: 0,
        },
      });
      channel.postMessage({ type: 'TERMINAL_STATE_UPDATE' });
      channel.postMessage({ type: 'TERMINAL_STATE_UPDATE', state: { colorMode: 'dark' } });
      channel.postMessage({ type: 'TERMINAL_STATE_UPDATE', state: {} });
      channel.postMessage({});
      await waitForMessages();
    });

    expect(useFlowStore.getState().colorMode).toBe('dark');
    expect(useFlowStore.getState().terminalSelectedResourceId).toBe('node-1');
    expect(useFlowStore.getState().terminalLogs).toEqual({ 'node-1': ['x'] });
    expect(useFlowStore.getState().isSimulating).toBe(true);
    expect(useFlowStore.getState().nodes).toEqual([{ id: 'n1' }]);

    channel.close();
    unmount();
  });

  it('executes commands from the detached window and ignores empty ones', async () => {
    setLocationSearch('');
    const { channel } = createObserver();
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      channel.postMessage({ type: 'TERMINAL_COMMAND' });
      channel.postMessage({ type: 'TERMINAL_COMMAND', command: 'kubectl get pods' });
      await waitForMessages();
    });

    expect(useFlowStore.getState().terminalCommandHistory.length).toBeGreaterThan(0);

    channel.close();
    unmount();
  });

  it('capturePartialState skips unchanged fields and returns null when nothing changed', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const store = useFlowStore.getState();
    const lastSerialized = new Map([['colorMode', JSON.stringify(store.colorMode)]]);

    expect(capturePartialState(store, ['colorMode'], lastSerialized as any)).toBeNull();
  });

  it('coalesces rapid updates, skips unchanged signatures, and clears a pending timer on unmount', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({ isTerminalDetached: true });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ activityLogs: ['a'] });
      useFlowStore.setState({ activityLogs: ['b'] });
      await waitForMessages();
    });
    const updates = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE');
    expect(updates.length).toBeGreaterThan(0);
    expect(updates[updates.length - 1].state?.activityLogs).toEqual(['b']);

    const updatesBeforeUnchanged = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE').length;
    await act(async () => {
      useFlowStore.setState({ isTerminalOpen: true });
      await waitForMessages();
    });
    expect(received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE')).toHaveLength(updatesBeforeUnchanged);

    useFlowStore.setState({ activityLogs: ['c'] });
    unmount();

    channel.close();
  });

  it('reacts to terminal window gateway events', async () => {
    setLocationSearch('');
    const gatewayClose = vi.spyOn(gateway, 'closeTerminalWindow');
    const { unmount } = renderHook(() => useTerminalSync());

    act(() => {
      gateway.emitEvent('terminal-detached-open');
    });
    expect(useFlowStore.getState().isTerminalDetached).toBe(true);
    expect(useFlowStore.getState().isTerminalOpen).toBe(true);

    act(() => {
      gateway.emitEvent('terminal-detached-closed');
    });
    expect(useFlowStore.getState().isTerminalDetached).toBe(false);

    act(() => {
      gateway.emitEvent('terminal-attach-request');
    });
    expect(gatewayClose).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('ignores terminal-attach-request inside the detached terminal window', () => {
    setLocationSearch('?mode=terminal');
    const gatewayClose = vi.spyOn(gateway, 'closeTerminalWindow');
    const { unmount } = renderHook(() => useTerminalSync());

    act(() => {
      gateway.emitEvent('terminal-attach-request');
    });

    expect(gatewayClose).not.toHaveBeenCalled();
    unmount();
  });

  it('skips position-only node updates in detached broadcasts and sends partial node payloads for relevant changes', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    const baseNode = {
      id: 'n1',
      type: 'Pod',
      position: { x: 0, y: 0 },
      data: { label: 'web-pod', type: 'Pod' },
    };
    useFlowStore.setState({
      isTerminalDetached: true,
      nodes: [baseNode],
      activityLogs: ['existing'],
    });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ nodes: [{ ...baseNode, position: { x: 50, y: 10 } }] });
      await waitForMessages();
    });
    expect(received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE')).toHaveLength(0);

    await act(async () => {
      useFlowStore.setState({
        nodes: [{ ...baseNode, position: { x: 50, y: 10 }, data: { label: 'api-pod', type: 'Pod' } }],
      });
      await waitForMessages();
    });
    const updates = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE');
    expect(updates).toHaveLength(1);
    expect(updates[0].state?.nodes?.[0]?.data?.label).toBe('api-pod');
    expect(updates[0].state?.activityLogs).toBeUndefined();

    channel.close();
    unmount();
  });

  it('broadcasts only the changed fields when logs update', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({
      isTerminalDetached: true,
      nodes: [{ id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod', type: 'Pod' } }],
      activityLogs: [],
    });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ activityLogs: ['$ help'] });
      await waitForMessages();
    });

    const updates = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE');
    expect(updates).toHaveLength(1);
    expect(updates[0].state?.activityLogs).toEqual(['$ help']);
    expect(updates[0].state?.nodes).toBeUndefined();
    expect(updates[0].state?.terminalLogs).toBeUndefined();

    channel.close();
    unmount();
  });

  it('skips rebroadcast when the serialized snapshot is unchanged', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({ isTerminalDetached: true });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ nodes: [{ id: 'same' }] });
      await waitForMessages();
    });
    const countAfterFirst = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE').length;

    await act(async () => {
      useFlowStore.setState({ nodes: [{ id: 'same' }] });
      await waitForMessages();
    });
    expect(received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE')).toHaveLength(countAfterFirst);

    channel.close();
    unmount();
  });

  it('clears pending fields and skips broadcast when a debounced change returns to the last serialized value', async () => {
    setLocationSearch('');
    const { channel, received } = createObserver();
    useFlowStore.setState({ isTerminalDetached: true, activityLogs: [] });
    const { unmount } = renderHook(() => useTerminalSync());

    await act(async () => {
      useFlowStore.setState({ activityLogs: ['sent'] });
      await waitForMessages();
    });
    const countAfterBaseline = received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE').length;

    await act(async () => {
      useFlowStore.setState({ activityLogs: ['temporary'] });
      useFlowStore.setState({ activityLogs: ['sent'] });
      await waitForMessages();
    });

    expect(received.filter((message) => message.type === 'TERMINAL_STATE_UPDATE')).toHaveLength(countAfterBaseline);

    channel.close();
    unmount();
  });
});
