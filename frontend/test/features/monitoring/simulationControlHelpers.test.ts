import { describe, it, expect, vi } from 'vitest';
import { handleSimulationControl } from '@/features/monitoring/simulationControlHelpers';

const createMockState = () => {
  const state: any = {
    isSimulating: false,
    isPaused: false,
    simulationSpeed: 1,
    startSimulation: vi.fn(() => {
      state.isSimulating = true;
      state.isPaused = false;
    }),
    pauseSimulation: vi.fn(() => {
      state.isSimulating = false;
      state.isPaused = true;
    }),
    stopSimulation: vi.fn(() => {
      state.isSimulating = false;
      state.isPaused = false;
    }),
    setSimulationSpeed: vi.fn((speed: number) => {
      state.simulationSpeed = speed;
    }),
  };
  return state;
};

describe('simulationControlHelpers', () => {
  it('handles simulation control actions: start, resume, pause, stop, speed', () => {
    const state = createMockState();
    const getState = () => state as any;

    handleSimulationControl({ action: 'start' }, getState);
    expect(state.startSimulation).toHaveBeenCalledTimes(1);

    handleSimulationControl({ action: 'resume' }, getState);
    expect(state.startSimulation).toHaveBeenCalledTimes(1);
    expect(state.isSimulating).toBe(true);

    handleSimulationControl({ action: 'pause' }, getState);
    expect(state.pauseSimulation).toHaveBeenCalledTimes(1);
    expect(state.isPaused).toBe(true);

    handleSimulationControl({ action: 'stop' }, getState);
    expect(state.stopSimulation).toHaveBeenCalledTimes(1);
    expect(state.isPaused).toBe(false);

    handleSimulationControl({ action: 'speed', speed: 10 }, getState);
    expect(state.setSimulationSpeed).toHaveBeenCalledWith(10);
  });

  it('applies the requested speed when starting and resuming', () => {
    const state = createMockState();
    const getState = () => state as any;

    handleSimulationControl({ action: 'start', speed: 5 }, getState);
    expect(state.setSimulationSpeed).toHaveBeenCalledWith(5);
    expect(state.startSimulation).toHaveBeenCalledTimes(1);
    expect(state.simulationSpeed).toBe(5);

    state.isPaused = true;
    state.isSimulating = false;
    handleSimulationControl({ action: 'resume', speed: 10 }, getState);
    expect(state.setSimulationSpeed).toHaveBeenLastCalledWith(10);
    expect(state.startSimulation).toHaveBeenCalledTimes(2);
  });

  it('ignores speed action when speed is missing or invalid, and ignores unknown action', () => {
    const state = createMockState();
    const getState = () => state as any;

    handleSimulationControl({ action: 'speed' }, getState);
    expect(state.setSimulationSpeed).not.toHaveBeenCalled();

    handleSimulationControl({ action: 'speed', speed: 3 }, getState);
    expect(state.setSimulationSpeed).not.toHaveBeenCalled();

    handleSimulationControl({ action: 'unknown' }, getState);
    expect(state.setSimulationSpeed).not.toHaveBeenCalled();
  });
});
