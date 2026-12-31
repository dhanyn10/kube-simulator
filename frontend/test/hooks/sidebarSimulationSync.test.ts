import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFlowStore } from '@/store';
import {
  createSettingsSyncSubscriber,
  handleMainWindowMessage,
} from '@/hooks/sidebarSyncHelpers';
import {
  createProfileClockPublisher,
  createSimulationStateBroadcaster,
  handleDetachedMessage,
  resolveProfileClock,
} from '@/hooks/sidebarSimulationSync';
import {
  getProfileSimulationClock,
  resetProfileSimulationClock,
} from '@/store/simulationClock';

describe('sidebar simulation sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetProfileSimulationClock();
    useFlowStore.setState({
      colorMode: 'dark',
      configuringNodeId: null,
      configuringEdgeId: null,
      internetProfileTargetId: 'net-1',
      isInternetProfileModalDetached: true,
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 0, currentMinuteIndex: 0 },
        } as any,
      ],
    });
  });

  it('falls back to the first Internet node when resolving the profile clock target', () => {
    const state = {
      ...useFlowStore.getState(),
      internetProfileTargetId: null,
      nodes: [
        { id: 'pod-1', type: 'Pod', data: {} },
        { id: 'net-fallback', type: 'Internet', data: {} },
      ],
    } as any;

    expect(resolveProfileClock(state)).toEqual({ nodeId: 'net-fallback' });
    expect(resolveProfileClock({ ...state, nodes: [] })).toBeNull();
  });

  it('throttles clock publishing and clears pending timers on immediate publishes', () => {
    vi.useFakeTimers();

    try {
      const publish = createProfileClockPublisher();

      publish(null);
      publish({ nodeId: 'clock-a' }, true);
      expect(getProfileSimulationClock().nodeId).toBe('clock-a');

      publish({ nodeId: 'clock-b' }, false);
      publish({ nodeId: 'clock-c' }, false);
      publish({ nodeId: 'clock-d' }, true);

      expect(getProfileSimulationClock().nodeId).toBe('clock-d');
    } finally {
      vi.useRealTimers();
    }
  });

  it('throttles simulation broadcasts and handles detached toggling and missing payloads', () => {
    vi.useFakeTimers();

    try {
      const postMessage = vi.fn();
      const channel = { postMessage } as any;
      const base = useFlowStore.getState();
      const makeState = (detached: boolean) =>
        ({
          ...base,
          isInternetProfileModalDetached: detached,
          nodes: [{ id: 'net-1', type: 'Internet', data: { currentTraffic: 100 } }],
        }) as any;
      let currentState = makeState(true);
      const broadcast = createSimulationStateBroadcaster(channel, () => currentState);

      const attachedState = makeState(false);
      broadcast(attachedState, resolveProfileClock(attachedState), true);
      expect(postMessage).not.toHaveBeenCalled();

      broadcast(currentState, null, true);
      expect(postMessage).toHaveBeenCalledTimes(1);

      broadcast(currentState, null, false);
      broadcast(currentState, null, false);
      broadcast(currentState, null, true);
      expect(postMessage).toHaveBeenCalledTimes(2);

      broadcast(currentState, null, false);
      currentState = makeState(false);
      vi.advanceTimersByTime(50);
      expect(postMessage).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles missing simulation payloads and applies saved resource limit updates', () => {
    handleDetachedMessage({ type: 'SIMULATION_STATE' }, useFlowStore.getState());
    handleDetachedMessage(
      { type: 'STATE_UPDATE', state: { savedResourceLimits: [{ id: 'limit-1' }] } },
      useFlowStore.getState()
    );

    expect(useFlowStore.getState().savedResourceLimits).toEqual([{ id: 'limit-1' }]);
  });

  it('applies SIMULATION_CONTROL messages from the detached window to the main store', () => {
    const store = useFlowStore.getState();
    const startSimulation = vi.fn();
    const pauseSimulation = vi.fn();
    const stopSimulation = vi.fn();
    const setSimulationSpeed = vi.fn();
    const mockStore = {
      ...store,
      startSimulation,
      pauseSimulation,
      stopSimulation,
      setSimulationSpeed,
    } as any;
    const channel = { postMessage: vi.fn() } as any;
    const gw = {} as any;

    handleMainWindowMessage({ type: 'SIMULATION_CONTROL', action: 'start' }, channel, mockStore, gw);
    handleMainWindowMessage({ type: 'SIMULATION_CONTROL', action: 'pause' }, channel, mockStore, gw);
    handleMainWindowMessage({ type: 'SIMULATION_CONTROL', action: 'stop' }, channel, mockStore, gw);
    handleMainWindowMessage({ type: 'SIMULATION_CONTROL', action: 'speed', speed: 5 }, channel, mockStore, gw);
    handleMainWindowMessage({ type: 'SIMULATION_CONTROL', action: 'speed', speed: 99 }, channel, mockStore, gw);

    expect(startSimulation).toHaveBeenCalledTimes(1);
    expect(pauseSimulation).toHaveBeenCalledTimes(1);
    expect(stopSimulation).toHaveBeenCalledTimes(1);
    expect(setSimulationSpeed).toHaveBeenCalledTimes(1);
    expect(setSimulationSpeed).toHaveBeenCalledWith(5);
  });

  it('applies SIMULATION_STATE messages to the detached window store', () => {
    handleDetachedMessage(
      {
        type: 'SIMULATION_STATE',
        simulation: { isSimulating: false, isPaused: true, simulationSpeed: 10 },
      },
      useFlowStore.getState()
    );

    expect(useFlowStore.getState().isPaused).toBe(true);
    expect(useFlowStore.getState().simulationSpeed).toBe(10);
  });

  it('skips store updates for simulation messages without recognized fields and applies clocks only', () => {
    handleDetachedMessage(
      {
        type: 'SIMULATION_STATE',
        simulation: {
          clock: {
            nodeId: 'net-1',
            currentHourIndex: 3,
            currentMinuteIndex: 140,
            currentTraffic: 200,
          },
        },
      },
      useFlowStore.getState()
    );

    expect(getProfileSimulationClock()).toMatchObject({
      nodeId: 'net-1',
      currentHourIndex: 3,
      currentMinuteIndex: 140,
      currentTraffic: 200,
    });
  });

  it('ignores late timer flushes after the pending clock was already published immediately', () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => {});

    try {
      const publish = createProfileClockPublisher();
      publish({ nodeId: 'clock-initial' }, true);
      publish({ nodeId: 'clock-queued' }, false);
      publish({ nodeId: 'clock-immediate' }, true);

      vi.advanceTimersByTime(50);

      expect(getProfileSimulationClock().nodeId).toBe('clock-immediate');
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('publishes attached profile clock to the local clock store and resets on close', () => {
    useFlowStore.setState({
      internetProfileTargetId: 'net-1',
      isInternetProfileModalOpen: true,
      isInternetProfileModalDetached: false,
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 0, currentMinuteIndex: 0, currentTraffic: 100 },
        } as any,
      ],
    });
    const channel = { postMessage: vi.fn() } as any;
    const gw = { emitEvent: vi.fn() } as any;
    const subscriber = createSettingsSyncSubscriber(channel, gw);

    useFlowStore.setState({
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 2, currentMinuteIndex: 120, currentTraffic: 700 },
        } as any,
      ],
    });
    subscriber(useFlowStore.getState());

    expect(getProfileSimulationClock()).toMatchObject({
      nodeId: 'net-1',
      currentHourIndex: 2,
      currentMinuteIndex: 120,
      currentTraffic: 700,
    });
    expect(channel.postMessage).not.toHaveBeenCalled();

    useFlowStore.setState({ isInternetProfileModalOpen: false });
    subscriber(useFlowStore.getState());
    expect(getProfileSimulationClock().nodeId).toBeNull();
  });

  it('skips clock computation and simulation broadcasts while the Traffic Profile window is attached', () => {
    useFlowStore.setState({
      internetProfileTargetId: 'net-1',
      isInternetProfileModalDetached: false,
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 0, currentMinuteIndex: 0 },
        } as any,
      ],
    });
    const channel = { postMessage: vi.fn() } as any;
    const gw = { emitEvent: vi.fn() } as any;
    const subscriber = createSettingsSyncSubscriber(channel, gw);

    useFlowStore.setState({
      isSimulating: true,
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 1, currentMinuteIndex: 60 },
        } as any,
      ],
    });
    subscriber(useFlowStore.getState());

    expect(channel.postMessage).not.toHaveBeenCalled();
  });

  it('broadcasts simulation state changes when the Traffic Profile window is detached', () => {
    const channel = { postMessage: vi.fn() } as any;
    const gw = { emitEvent: vi.fn() } as any;
    const subscriber = createSettingsSyncSubscriber(channel, gw);

    useFlowStore.setState({ isSimulating: true, isPaused: false });
    subscriber(useFlowStore.getState());

    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: {
        isSimulating: true,
        isPaused: false,
        simulationSpeed: 1,
        activeSimulationEdges: [],
        clock: { nodeId: 'net-1', currentHourIndex: 0, currentMinuteIndex: 0 },
      },
    });

    channel.postMessage.mockClear();
    useFlowStore.setState({ isPaused: true });
    subscriber(useFlowStore.getState());
    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: {
        isSimulating: true,
        isPaused: true,
        simulationSpeed: 1,
        activeSimulationEdges: [],
        clock: { nodeId: 'net-1', currentHourIndex: 0, currentMinuteIndex: 0 },
      },
    });
  });

  it('broadcasts clock changes for the detached Traffic Profile and applies them locally', async () => {
    const channel = { postMessage: vi.fn() } as any;
    const gw = { emitEvent: vi.fn() } as any;
    const subscriber = createSettingsSyncSubscriber(channel, gw);

    useFlowStore.setState({
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 1, currentMinuteIndex: 75, currentTraffic: 420 },
        } as any,
      ],
    });
    subscriber(useFlowStore.getState());

    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: {
        isSimulating: false,
        isPaused: false,
        simulationSpeed: 1,
        activeSimulationEdges: [],
        clock: {
          nodeId: 'net-1',
          currentHourIndex: 1,
          currentMinuteIndex: 75,
          currentTraffic: 420,
        },
      },
    });

    channel.postMessage.mockClear();
    useFlowStore.setState({
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { currentHourIndex: 1, currentMinuteIndex: 80, currentTraffic: 430 },
        } as any,
      ],
    });
    subscriber(useFlowStore.getState());
    expect(channel.postMessage).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 70));
    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: {
        isSimulating: false,
        isPaused: false,
        simulationSpeed: 1,
        activeSimulationEdges: [],
        clock: {
          nodeId: 'net-1',
          currentHourIndex: 1,
          currentMinuteIndex: 80,
          currentTraffic: 430,
        },
      },
    });

    handleDetachedMessage(
      {
        type: 'SIMULATION_STATE',
        simulation: {
          activeSimulationEdges: ['edge-9'],
          clock: {
            nodeId: 'net-1',
            currentHourIndex: 2,
            currentMinuteIndex: 130,
            currentTraffic: 510,
          },
        },
      },
      useFlowStore.getState()
    );

    expect(useFlowStore.getState().activeSimulationEdges).toEqual(['edge-9']);
    const clock = getProfileSimulationClock();
    expect(clock.nodeId).toBe('net-1');
    expect(clock.currentHourIndex).toBe(2);
    expect(clock.currentMinuteIndex).toBe(130);
    expect(clock.currentTraffic).toBe(510);
    const node = useFlowStore.getState().nodes.find((item: any) => item.id === 'net-1');
    expect(node?.data.currentMinuteIndex).toBe(80);
  });
});
