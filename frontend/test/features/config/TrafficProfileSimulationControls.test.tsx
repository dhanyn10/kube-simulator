import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TrafficProfileSimulationControls } from '@/features/config/TrafficProfileSimulationControls';
import { useFlowStore } from '@/store';
import '@testing-library/jest-dom';

const internetNode = (withProfile = false) => ({
  id: 'net-1',
  type: 'Internet',
  data: withProfile ? { label: 'Internet', connectionProfile: { name: 'E-Commerce' } } : { label: 'Internet' },
}) as any;

describe('TrafficProfileSimulationControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [internetNode()],
      edges: [],
      savedResourceLimits: [],
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
      colorMode: 'dark',
    });
  });

  it('renders the main-window Play button and starts via store actions when attached', () => {
    const startSimulation = vi.fn();
    useFlowStore.setState({ startSimulation });

    render(<TrafficProfileSimulationControls colorMode="dark" />);

    expect(screen.getByTestId('traffic-profile-simulation-controls')).toBeDefined();
    const playButton = screen.getByRole('button', { name: /play/i });
    expect(playButton.title).toBe('Start Simulation');
    fireEvent.click(playButton);
    expect(startSimulation).toHaveBeenCalledTimes(1);
  });

  it('disables Play when there is no Internet card', () => {
    useFlowStore.setState({ nodes: [] });
    render(<TrafficProfileSimulationControls colorMode="dark" />);

    const playButton = screen.getByRole('button', { name: /play/i });
    expect(playButton).toBeDisabled();
    expect(playButton.title).toBe('Add an Internet card to start simulation');
  });

  it('shows Pause and Stop while simulating and calls store actions', () => {
    const pauseSimulation = vi.fn();
    const stopSimulation = vi.fn();
    useFlowStore.setState({ isSimulating: true, pauseSimulation, stopSimulation });

    render(<TrafficProfileSimulationControls colorMode="dark" />);

    expect(screen.getByTestId('simulation-button-group')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /pause/i }));
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    expect(pauseSimulation).toHaveBeenCalledTimes(1);
    expect(stopSimulation).toHaveBeenCalledTimes(1);
  });

  it('uses bridge actions when detached and forwards speed changes', () => {
    useFlowStore.setState({
      nodes: [internetNode(true)],
      isSimulating: true,
      simulationSpeed: 1,
    });
    const actions = {
      startSimulation: vi.fn(),
      pauseSimulation: vi.fn(),
      stopSimulation: vi.fn(),
      setSimulationSpeed: vi.fn(),
    };
    const storePause = vi.fn();
    useFlowStore.setState({ pauseSimulation: storePause });

    render(<TrafficProfileSimulationControls colorMode="light" actions={actions} />);

    fireEvent.click(screen.getByRole('button', { name: /pause/i }));
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    fireEvent.click(screen.getByTestId('speed-btn-5x'));

    expect(actions.pauseSimulation).toHaveBeenCalledTimes(1);
    expect(actions.stopSimulation).toHaveBeenCalledTimes(1);
    expect(actions.setSimulationSpeed).toHaveBeenCalledWith(5);
    expect(storePause).not.toHaveBeenCalled();
  });

  it('shows Resume + Stop when paused and uses provided start action', () => {
    useFlowStore.setState({ isSimulating: false, isPaused: true });
    const actions = {
      startSimulation: vi.fn(),
      pauseSimulation: vi.fn(),
      stopSimulation: vi.fn(),
      setSimulationSpeed: vi.fn(),
    };

    render(<TrafficProfileSimulationControls colorMode="dark" actions={actions} />);

    fireEvent.click(screen.getByRole('button', { name: /resume/i }));
    expect(actions.startSimulation).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /stop/i })).toBeDefined();
  });
});
