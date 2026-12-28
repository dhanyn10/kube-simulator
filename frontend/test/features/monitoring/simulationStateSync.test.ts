import { describe, it, expect, vi } from 'vitest';
import {
  applySimulationStateUpdate,
  normalizeSimulationSpeed,
  parseSimulationStateEvent,
  syncBrokerSimulationState,
  type SimulationStateSnapshot,
} from '@/features/monitoring/simulationStateSync';

describe('simulationStateSync', () => {
  describe('parseSimulationStateEvent', () => {
    it('normalizes paused broker state as not simulating', () => {
      expect(parseSimulationStateEvent(JSON.stringify({ isSimulating: true, isPaused: true, speed: 5 })))
        .toEqual({ isSimulating: false, isPaused: true, speed: 5 });
    });

    it('parses running, stopped, partial, speed-only, and object payloads', () => {
      expect(parseSimulationStateEvent('{"isSimulating":true,"isPaused":false,"speed":10}'))
        .toEqual({ isSimulating: true, isPaused: false, speed: 10 });
      expect(parseSimulationStateEvent({ type: 'SIMULATION_STATE', isSimulating: false, isPaused: false, speed: 1 }))
        .toEqual({ isSimulating: false, isPaused: false, speed: 1 });
      expect(parseSimulationStateEvent(JSON.stringify({ isPaused: false })))
        .toEqual({ isSimulating: true, isPaused: false });
      expect(parseSimulationStateEvent(10)).toEqual({ speed: 10 });
      expect(parseSimulationStateEvent('{"isSimulating":true}'))
        .toEqual({ isSimulating: true, isPaused: false });
      expect(parseSimulationStateEvent({ speed: 5 })).toEqual({ speed: 5 });
      expect(parseSimulationStateEvent({ isSimulating: false })).toEqual({ isSimulating: false });
    });

    it('rejects invalid JSON, unsupported speeds, and empty payloads', () => {
      expect(parseSimulationStateEvent('not json')).toBeNull();
      expect(parseSimulationStateEvent('null')).toBeNull();
      expect(parseSimulationStateEvent({ speed: 2 })).toBeNull();
      expect(parseSimulationStateEvent({})).toBeNull();
      expect(parseSimulationStateEvent(3)).toBeNull();
      expect(parseSimulationStateEvent(undefined)).toBeNull();
    });
  });

  it('normalizeSimulationSpeed accepts only 1, 5, and 10', () => {
    expect(normalizeSimulationSpeed(1)).toBe(1);
    expect(normalizeSimulationSpeed(5)).toBe(5);
    expect(normalizeSimulationSpeed(10)).toBe(10);
    expect(normalizeSimulationSpeed(2)).toBeUndefined();
    expect(normalizeSimulationSpeed('5')).toBeUndefined();
  });

  describe('applySimulationStateUpdate', () => {
    const createStore = (overrides: Partial<any> = {}) => {
      const state: any = {
        isSimulating: false,
        isPaused: false,
        simulationSpeed: 1,
        startSimulation: vi.fn(() => { state.isSimulating = true; state.isPaused = false; }),
        pauseSimulation: vi.fn(() => { state.isSimulating = false; state.isPaused = true; }),
        stopSimulation: vi.fn(() => { state.isSimulating = false; state.isPaused = false; }),
        setSimulationSpeed: vi.fn((speed: number) => { state.simulationSpeed = speed; }),
        ...overrides,
      };
      return { state, getState: () => state as any };
    };

    it('starts when requested and is idempotent when already running', () => {
      const { state, getState } = createStore();
      applySimulationStateUpdate({ isSimulating: true, isPaused: false, speed: 5 }, getState);
      expect(state.setSimulationSpeed).toHaveBeenCalledWith(5);
      expect(state.startSimulation).toHaveBeenCalledTimes(1);

      applySimulationStateUpdate({ isSimulating: true, isPaused: false, speed: 5 }, getState);
      expect(state.setSimulationSpeed).toHaveBeenCalledTimes(1);
      expect(state.startSimulation).toHaveBeenCalledTimes(1);
    });

    it('resumes from paused with the requested speed and applies pauses/stops idempotently', () => {
      const { state, getState } = createStore();
      applySimulationStateUpdate({ isSimulating: false, isPaused: true }, getState);
      expect(state.pauseSimulation).toHaveBeenCalledTimes(1);
      applySimulationStateUpdate({ isSimulating: false, isPaused: true }, getState);
      expect(state.pauseSimulation).toHaveBeenCalledTimes(1);

      applySimulationStateUpdate({ isSimulating: true, isPaused: false, speed: 10 }, getState);
      expect(state.setSimulationSpeed).toHaveBeenCalledWith(10);
      expect(state.startSimulation).toHaveBeenCalledTimes(1);

      applySimulationStateUpdate({ isSimulating: false, isPaused: false }, getState);
      expect(state.stopSimulation).toHaveBeenCalledTimes(1);
      applySimulationStateUpdate({ isSimulating: false, isPaused: false }, getState);
      expect(state.stopSimulation).toHaveBeenCalledTimes(1);
    });

    it('applies speed-only updates and stops a running store for explicit false', () => {
      const { state, getState } = createStore({ isSimulating: true });
      applySimulationStateUpdate({ speed: 5 }, getState);
      expect(state.setSimulationSpeed).toHaveBeenCalledWith(5);
      expect(state.stopSimulation).not.toHaveBeenCalled();

      applySimulationStateUpdate({ isSimulating: false }, getState);
      expect(state.stopSimulation).toHaveBeenCalledTimes(1);
    });
  });

  describe('syncBrokerSimulationState', () => {
    const createGateway = () => ({
      startSimulation: vi.fn().mockResolvedValue(true),
      pauseSimulation: vi.fn().mockResolvedValue(true),
      stopSimulation: vi.fn().mockResolvedValue(true),
      setSimulationSpeed: vi.fn().mockResolvedValue(true),
    });
    const snapshot = (overrides: Partial<SimulationStateSnapshot> = {}): SimulationStateSnapshot => ({
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
      ...overrides,
    });

    it('starts, pauses, stops, and changes speed on matching transitions', () => {
      const gw = createGateway();
      syncBrokerSimulationState(gw, snapshot(), snapshot({ isSimulating: true, simulationSpeed: 5 }));
      expect(gw.startSimulation).toHaveBeenCalledWith(5);

      syncBrokerSimulationState(
        gw,
        snapshot({ isSimulating: true, simulationSpeed: 5 }),
        snapshot({ isSimulating: true, simulationSpeed: 10 }),
      );
      expect(gw.setSimulationSpeed).toHaveBeenCalledWith(10);

      syncBrokerSimulationState(gw, snapshot({ isSimulating: true }), snapshot({ isPaused: true }));
      expect(gw.pauseSimulation).toHaveBeenCalledTimes(1);

      syncBrokerSimulationState(gw, snapshot({ isPaused: true, simulationSpeed: 5 }), snapshot({ isPaused: true, simulationSpeed: 1 }));
      expect(gw.setSimulationSpeed).toHaveBeenLastCalledWith(1);

      syncBrokerSimulationState(gw, snapshot({ isSimulating: true }), snapshot());
      expect(gw.stopSimulation).toHaveBeenCalledTimes(1);
    });

    it('does not call the broker when state is unchanged', () => {
      const gw = createGateway();
      const running = snapshot({ isSimulating: true, simulationSpeed: 5 });
      syncBrokerSimulationState(gw, running, { ...running });
      expect(gw.startSimulation).not.toHaveBeenCalled();
      expect(gw.setSimulationSpeed).not.toHaveBeenCalled();
      expect(gw.pauseSimulation).not.toHaveBeenCalled();
      expect(gw.stopSimulation).not.toHaveBeenCalled();
    });
  });
});
