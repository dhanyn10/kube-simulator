import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TrafficProfileSimulationControls } from '@/features/config/TrafficProfileSimulationControls';
import { useFlowStore } from '@/store';
import { SIDEBAR_CHANNEL_NAME } from '@/hooks/useSidebarSync';
import '@testing-library/jest-dom';

const internetNode = {
  id: 'net-1',
  type: 'Internet',
  data: { label: 'Internet', connectionProfile: { name: 'E-Commerce', hourly: {} } },
} as any;

describe('TrafficProfileSimulationControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [internetNode],
      edges: [],
      savedResourceLimits: [],
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
    });
  });

  afterEach(() => {
    useFlowStore.setState({ isSimulating: false, isPaused: false, simulationSpeed: 1 });
  });

  it('drives store simulation actions directly in attached mode', () => {
    const startSimulation = vi.fn();
    const pauseSimulation = vi.fn();
    const stopSimulation = vi.fn();
    const setSimulationSpeed = vi.fn();
    useFlowStore.setState({
      startSimulation,
      pauseSimulation,
      stopSimulation,
      setSimulationSpeed,
    });

    render(<TrafficProfileSimulationControls detached={false} />);

    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    expect(startSimulation).toHaveBeenCalledTimes(1);

    act(() => {
      useFlowStore.setState({ isSimulating: true });
    });
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));
    expect(pauseSimulation).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    expect(stopSimulation).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('speed-btn-5x'));
    expect(setSimulationSpeed).toHaveBeenCalledWith(5);
  });

  it('forwards detached controls to the main window and mirrors state locally', async () => {
    const startSimulation = vi.fn();
    useFlowStore.setState({ startSimulation });

    const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
    const messages: any[] = [];
    channel.onmessage = (event) => messages.push(event.data);

    try {
      render(<TrafficProfileSimulationControls detached />);

      fireEvent.click(screen.getByRole('button', { name: /play/i }));
      expect(useFlowStore.getState().isSimulating).toBe(true);
      expect(useFlowStore.getState().isPaused).toBe(false);
      expect(startSimulation).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId('speed-btn-10x'));
      expect(useFlowStore.getState().simulationSpeed).toBe(10);

      fireEvent.click(screen.getByRole('button', { name: /pause/i }));
      expect(useFlowStore.getState().isSimulating).toBe(false);
      expect(useFlowStore.getState().isPaused).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: /stop/i }));
      expect(useFlowStore.getState().isSimulating).toBe(false);
      expect(useFlowStore.getState().isPaused).toBe(false);

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });

      expect(messages).toEqual(
        expect.arrayContaining([
          { type: 'SIMULATION_CONTROL', action: 'start' },
          { type: 'SIMULATION_CONTROL', action: 'speed', speed: 10 },
          { type: 'SIMULATION_CONTROL', action: 'pause' },
          { type: 'SIMULATION_CONTROL', action: 'stop' },
        ])
      );
    } finally {
      channel.close();
    }
  });

  it('mirrors detached control state even when BroadcastChannel is unavailable', () => {
    const originalBroadcastChannel = (globalThis as any).BroadcastChannel;
    (globalThis as any).BroadcastChannel = undefined;

    try {
      render(<TrafficProfileSimulationControls detached />);

      fireEvent.click(screen.getByRole('button', { name: /play/i }));

      expect(useFlowStore.getState().isSimulating).toBe(true);
      expect(useFlowStore.getState().isPaused).toBe(false);
    } finally {
      (globalThis as any).BroadcastChannel = originalBroadcastChannel;
    }
  });

  it('shows idle, simulating, and paused states in detached mode', () => {
    render(<TrafficProfileSimulationControls detached />);
    expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument();

    act(() => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
    });
    expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();

    act(() => {
      useFlowStore.setState({ isSimulating: false, isPaused: true });
    });
    expect(screen.getByRole('button', { name: /resume/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
  });
});
