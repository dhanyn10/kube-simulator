import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  processWorkloadSimulation: vi.fn(),
  updateInternetTraffic: vi.fn(),
  calculateReachability: vi.fn(),
  buildEdgeMaps: vi.fn(),
  classifyNodes: vi.fn(),
  simulateAllResourceLogs: vi.fn(),
  broadcastMetrics: vi.fn(),
  hasMonitorError: vi.fn(),
  pauseSimulation: vi.fn(),
  handleTicksActivityLogs: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/features/simulation/simulation', () => ({
  processWorkloadSimulation: mocks.processWorkloadSimulation,
}));

vi.mock('@/features/simulation/simulationTraffic', () => ({
  updateInternetTraffic: mocks.updateInternetTraffic,
}));

vi.mock('@/features/simulation/simulationReachability', () => ({
  calculateReachability: mocks.calculateReachability,
}));

vi.mock('@/store/nodeHelpers', () => ({
  syncDeployment: vi.fn(),
}));

vi.mock('@/store/handlers/uiHelpers', () => ({
  buildEdgeMaps: mocks.buildEdgeMaps,
  classifyNodes: mocks.classifyNodes,
  simulateAllResourceLogs: mocks.simulateAllResourceLogs,
}));

vi.mock('@/features/simulation/simulationManager', () => ({
  broadcastMetrics: mocks.broadcastMetrics,
  hasMonitorError: mocks.hasMonitorError,
  pauseSimulation: mocks.pauseSimulation,
}));

vi.mock('@/features/logging/simulationLogs', () => ({
  handleTicksActivityLogs: mocks.handleTicksActivityLogs,
}));

vi.mock('@/features/logging/logger', () => ({
  logger: {
    error: mocks.loggerError,
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

import { runSimulationTick } from '@/features/simulation/simulationTick';

const makeState = (overrides: Record<string, unknown> = {}) =>
  ({
    nodes: [],
    edges: [],
    activeSimulationEdges: [],
    simulationMetrics: {},
    savedResourceLimits: [],
    activeIdentity: 'dev',
    simulationSpeed: 1,
    ...overrides,
  }) as any;

const makeContext = () => {
  const addLog = vi.fn();
  const addActivityLog = vi.fn();
  const get = vi.fn(() => ({
    addLog,
    addActivityLog,
    isSimulating: true,
    isPaused: false,
  }));
  const set = vi.fn();
  const simulationInterval = { current: null };
  return { addLog, addActivityLog, get, set, simulationInterval };
};

const emptyClassification = (overrides: Record<string, unknown> = {}) => ({
  workloads: [],
  internetNodes: [],
  nodeMap: new Map(),
  childPodMap: new Map(),
  nodeIndexMap: new Map(),
  ...overrides,
});

describe('runSimulationTick', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.buildEdgeMaps.mockReturnValue({ edgeMap: new Map(), targetEdgeMap: new Map() });
    mocks.classifyNodes.mockReturnValue(emptyClassification());
    mocks.updateInternetTraffic.mockReturnValue({ hasChanges: false });
    mocks.calculateReachability.mockReturnValue(new Set());
    mocks.processWorkloadSimulation.mockReturnValue({ hasChanges: false });
    mocks.hasMonitorError.mockReturnValue(false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('normalizes simulation log levels and writes activity feed entries', () => {
    const { addLog, addActivityLog, get, set, simulationInterval } = makeContext();
    mocks.classifyNodes.mockReturnValue(emptyClassification({
      workloads: [{ id: 'w1', type: 'Deployment', data: {} }],
    }));
    mocks.processWorkloadSimulation.mockImplementation((_workload, ctx) => {
      ctx.onLog('warning', 'warning message', 'Simulation');
      ctx.onLog('warn', 'warn message', 'Simulation');
      ctx.onLog('error', 'error message', 'Simulation');
      ctx.onLog('fatal', 'fatal message', 'Simulation');
      ctx.onLog('info', 'info message', 'Simulation');
      ctx.onLog('unexpected', 'default message', 'Simulation');
      ctx.onLog('warning', 'other category warning', 'Other');
      return { hasChanges: false };
    });

    runSimulationTick({
      state: makeState(),
      ticks: 1,
      set,
      get,
      simulationInterval,
    });

    expect(addActivityLog).toHaveBeenCalledWith('[Simulation] warning message');
    expect(addActivityLog).toHaveBeenCalledWith('[Simulation] error message');
    expect(addActivityLog).not.toHaveBeenCalledWith('[Simulation] other category warning');
    expect(addLog).toHaveBeenCalledWith('warn', 'warning message', 'Simulation');
    expect(addLog).toHaveBeenCalledWith('warn', 'warn message', 'Simulation');
    expect(addLog).toHaveBeenCalledWith('error', 'error message', 'Simulation');
    expect(addLog).toHaveBeenCalledWith('fatal', 'fatal message', 'Simulation');
    expect(addLog).toHaveBeenCalledWith('info', 'info message', 'Simulation');
    expect(addLog).toHaveBeenCalledWith('info', 'default message', 'Simulation');
  });

  it('syncs traffic in place when production commit is skipped and collects reachable ids', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { get, set, simulationInterval } = makeContext();
    const internetNode = { id: 'i1', type: 'Internet', data: { traffic: 10 } } as any;
    const unchangedNode = { id: 's1', type: 'Service', data: {} } as any;
    const nodes = [internetNode, unchangedNode];
    mocks.classifyNodes.mockReturnValue(emptyClassification({ internetNodes: [internetNode] }));
    mocks.calculateReachability.mockReturnValue(new Set(['i1', 'dep-1']));
    mocks.updateInternetTraffic.mockImplementation((_node, ctx) => {
      const current = ctx.updatedNodes[0];
      ctx.updatedNodes[0] = {
        ...current,
        data: { ...current.data, traffic: 25 },
      };
      return { hasChanges: true };
    });

    runSimulationTick({
      state: makeState({ nodes }),
      ticks: 4,
      set,
      get,
      simulationInterval,
    });

    expect(nodes[0].data.traffic).toBe(25);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).not.toHaveProperty('nodes');
    const logOptions = mocks.simulateAllResourceLogs.mock.calls[0][3];
    expect(logOptions.reachableNodeIds).toEqual(new Set(['i1', 'dep-1']));
  });

  it('commits nodes on production ticks aligned with the commit cadence', () => {
    vi.stubEnv('NODE_ENV', 'production');

    for (const ticks of [2, 7]) {
      const { get, set, simulationInterval } = makeContext();
      const internetNode = { id: 'i1', type: 'Internet', data: { traffic: 10 } } as any;
      mocks.classifyNodes.mockReturnValue(emptyClassification({ internetNodes: [internetNode] }));
      mocks.updateInternetTraffic.mockReturnValue({ hasChanges: true });

      runSimulationTick({
        state: makeState({ nodes: [internetNode] }),
        ticks,
        set,
        get,
        simulationInterval,
      });

      expect(set.mock.calls[0][0]).toHaveProperty('nodes');
    }
  });

  it('treats workload simulation changes as structural and reports HPA metrics', () => {
    const { get, set, simulationInterval } = makeContext();
    const dep = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'dep', hpas: [{ id: 'h1', name: 'hpa' }] },
    } as any;
    const plainDep = { id: 'dep-2', type: 'Deployment', data: {} } as any;
    const pod = { id: 'pod-1', type: 'Pod', parentId: 'dep-1', data: {} } as any;
    const standalonePod = { id: 'pod-2', type: 'Pod', data: {} } as any;
    const internetNode = { id: 'i1', type: 'Internet', data: { trafficSpeed: 0 } } as any;

    mocks.classifyNodes.mockReturnValue(emptyClassification({
      workloads: [{ id: 'dep-1' }, { id: 'dep-2' }],
      internetNodes: [internetNode],
    }));
    mocks.processWorkloadSimulation
      .mockReturnValueOnce({ hasChanges: true })
      .mockReturnValueOnce({ hasChanges: false });

    runSimulationTick({
      state: makeState({ nodes: [dep, plainDep, pod, standalonePod, internetNode] }),
      ticks: 4,
      set,
      get,
      simulationInterval,
    });

    expect(set.mock.calls[0][0]).toHaveProperty('nodes');
    expect(mocks.processWorkloadSimulation).toHaveBeenCalledTimes(2);
    const broadcastOptions = mocks.broadcastMetrics.mock.calls[0][2];
    expect(broadcastOptions.hasHpa).toBe(true);
    const broadcastNodes = mocks.broadcastMetrics.mock.calls[0][1];
    expect(broadcastNodes.map((node: any) => node.id)).toEqual([
      'dep-1',
      'dep-2',
      'pod-2',
    ]);
  });
});
