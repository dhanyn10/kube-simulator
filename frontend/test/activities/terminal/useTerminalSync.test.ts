import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useTerminalSync,
  TERMINAL_CHANNEL_NAME,
  TERMINAL_SYNC_DEBOUNCE_MS,
  TerminalSyncMessage,
} from '@/activities/terminal/useTerminalSync';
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
});
