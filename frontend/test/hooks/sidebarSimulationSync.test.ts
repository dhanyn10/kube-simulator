import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFlowStore } from '@/store';
import {
  createSettingsSyncSubscriber,
  handleMainWindowMessage,
} from '@/hooks/sidebarSyncHelpers';
import { handleDetachedMessage } from '@/hooks/sidebarSimulationSync';

describe('sidebar simulation sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      configuringNodeId: null,
      configuringEdgeId: null,
      internetProfileTargetId: 'net-1',
      isInternetProfileModalDetached: true,
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
    });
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

  it('broadcasts simulation state changes when the Traffic Profile window is detached', () => {
    const channel = { postMessage: vi.fn() } as any;
    const gw = { emitEvent: vi.fn() } as any;
    const subscriber = createSettingsSyncSubscriber(channel, gw);

    useFlowStore.setState({ isSimulating: true, isPaused: false });
    subscriber(useFlowStore.getState());

    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: { isSimulating: true, isPaused: false, simulationSpeed: 1 },
    });

    channel.postMessage.mockClear();
    useFlowStore.setState({ isPaused: true });
    subscriber(useFlowStore.getState());
    expect(channel.postMessage).toHaveBeenCalledWith({
      type: 'SIMULATION_STATE',
      simulation: { isSimulating: true, isPaused: true, simulationSpeed: 1 },
    });
  });
});
