import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import {
  startSimulationRuntime,
  simulationInterval,
} from '@/features/simulation/simulationRuntime';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';

const buildState = () => ({
  nodes: [
    { id: 'internet-1', type: 'Internet', position: { x: 0, y: 0 }, data: { label: 'Internet' } },
    { id: 'dep-1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'web', hpas: [] } },
    { id: 'svc-1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'svc', hpas: [] } },
  ] as Node[],
  edges: [] as Edge[],
  colorMode: 'dark' as const,
  simulationMetrics: {},
  isPaused: false,
  simulationSpeed: 1 as const,
  isTerminalAutoOpenOnPlay: true,
  isSimulating: false,
  isTerminalOpen: false,
  terminalActiveTab: 'overview',
  activityLogs: [] as string[],
  terminalLogs: {},
});

describe('simulationRuntime startSimulationRuntime', () => {
  let state: ReturnType<typeof buildState>;

  const set = (patch: any) => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  };
  const get = () => state as any;

  beforeEach(() => {
    vi.useFakeTimers();
    setBackendGateway(new MockBackendGateway());
    state = buildState();
  });

  afterEach(() => {
    if (simulationInterval.current) {
      clearInterval(simulationInterval.current);
      simulationInterval.current = null;
    }
    vi.clearAllTimers();
    vi.useRealTimers();
    resetBackendGateway();
  });

  it('evaluates HPA arrays on non-HPA nodes and auto-opens the terminal when enabled', () => {
    startSimulationRuntime(undefined, set, get);

    // The `hpas: []` data above forces evaluation of the array-length condition
    // for nodes whose type is not HPA.
    expect(state.isSimulating).toBe(true);
    expect(state.isPaused).toBe(false);
    expect(state.isTerminalOpen).toBe(true);
    expect(state.terminalActiveTab).toBe('activity');
    expect(state.activeSimulationEdges).toEqual([]);
    expect(simulationInterval.current).not.toBeNull();
  });

  it('stays idle and warns when there is no Internet node to seed traffic', () => {
    state.nodes = [
      { id: 'svc-1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'svc' } },
    ] as Node[];
    state.isSimulating = true;
    state.isPaused = true;

    startSimulationRuntime(undefined, set, get);

    expect(state.isSimulating).toBe(false);
    expect(state.isPaused).toBe(false);
    expect(simulationInterval.current).toBeNull();
  });
});
