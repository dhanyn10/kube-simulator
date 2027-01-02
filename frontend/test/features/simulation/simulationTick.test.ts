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

  it('does not commit or mutate nodes for traffic-only ticks and collects reachable ids', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { get, set, simulationInterval } = makeContext();
    const internetNode = { id: 'i1', type: 'Internet', data: { traffic: 10 } } as any;
    const unchangedNode = { id: 's1', type: 'Service', data: {} } as any;
    const nodes = [internetNode, unchangedNode];
    mocks.classifyNodes.mockReturnValue(emptyClassification({ internetNodes: [internetNode] }));
    mocks.calculateReachability.mockReturnValue(new Set(['i1', 'dep-1']));
    mocks.updateInternetTraffic.mockImplementation((_node, ctx) => {
      ctx.runtimeStore?.set('i1', { currentTraffic: 25 });
      return { hasChanges: true };
    });

    runSimulationTick({
      state: makeState({ nodes }),
      ticks: 4,
      set,
      get,
      simulationInterval,
    });

    expect(nodes[0].data.traffic).toBe(10);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).not.toHaveProperty('nodes');
    expect(mocks.updateInternetTraffic.mock.calls[0][1].runtimeStore).toBeDefined();
    const logOptions = mocks.simulateAllResourceLogs.mock.calls[0][3];
    expect(logOptions.reachableNodeIds).toEqual(new Set(['i1', 'dep-1']));
  });

  it('does not commit nodes for traffic-only ticks even at commit cadence boundaries', () => {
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

      expect(set.mock.calls[0][0]).not.toHaveProperty('nodes');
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

  it('advances pending pods across ticks and logs transitions with label fallback', () => {
    const { addActivityLog, get, set, simulationInterval } = makeContext();
    const nodes = [
      { id: 'pod-1', type: 'Pod', data: { label: 'api', status: 'pending' } },
      { id: 'pod-2', type: 'Pod', data: { label: 'worker', status: 'pending', pendingTicks: 1 } },
      { id: 'pod-3', type: 'Pod', data: { status: 'pending', pendingTicks: 2 } },
      { id: 'svc-1', type: 'Service', data: { status: 'pending' } },
      { id: 'pod-ready', type: 'Pod', data: { label: 'ready', status: 'ready' } },
    ] as any[];

    runSimulationTick({
      state: makeState({ nodes }),
      ticks: 1,
      set,
      get,
      simulationInterval,
    });

    const updated = set.mock.calls[0][0].nodes;
    expect(updated[0].data).toMatchObject({ pendingTicks: 1, status: 'pending' });
    expect(updated[1].data).toMatchObject({ pendingTicks: 2, status: 'ready' });
    expect(updated[2].data).toMatchObject({ pendingTicks: 3, status: 'ready' });
    expect(updated[3]).toBe(nodes[3]);
    expect(updated[4]).toBe(nodes[4]);
    expect(addActivityLog).toHaveBeenCalledWith('pod/worker status transitioned from Pending to Running');
    expect(addActivityLog).toHaveBeenCalledWith('pod/pod-3 status transitioned from Pending to Running');
  });

  it('rolls out deployments one pod at a time and completes eligible rollouts', () => {
    const { addActivityLog, get, set, simulationInterval } = makeContext();
    const dep1 = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'web', isRollingUpdate: true, rolloutTargetImage: 'v2' },
    };
    const oldPod1 = {
      id: 'pod-old-1',
      type: 'Pod',
      parentId: 'dep-1',
      data: { label: 'old-1', image: 'v1', status: 'ready' },
    };
    const newPod1 = {
      id: 'pod-new-1',
      type: 'Pod',
      parentId: 'dep-1',
      data: { label: 'new-1', image: 'v2', status: 'ready' },
    };
    const dep2 = {
      id: 'dep-2',
      type: 'Deployment',
      data: { isRollingUpdate: true, rolloutTargetImage: 'v3' },
    };
    const dep3 = {
      id: 'dep-3',
      type: 'Deployment',
      data: { label: 'blocked', isRollingUpdate: true, rolloutTargetImage: 'v4' },
    };
    const blockedPod = {
      id: 'pod-blocked',
      type: 'Pod',
      parentId: 'dep-3',
      data: { image: 'v3', status: 'pending' },
    };
    const dep4 = {
      id: 'dep-4',
      type: 'Deployment',
      data: { label: 'steady', isRollingUpdate: false },
    };
    const service = { id: 'svc-1', type: 'Service', data: {} };
    const dep5 = {
      id: 'dep-5',
      type: 'Deployment',
      data: { label: 'bare-old', isRollingUpdate: true, rolloutTargetImage: 'v5' },
    };
    const oldPod5 = {
      id: 'pod-old-5',
      type: 'Pod',
      parentId: 'dep-5',
      data: { image: 'v0', status: 'ready' },
    };
    const dep6 = {
      id: 'dep-6',
      type: 'Deployment',
      data: { label: 'done-label', isRollingUpdate: true, rolloutTargetImage: 'v6' },
    };
    const newPod6 = {
      id: 'pod-new-6',
      type: 'Pod',
      parentId: 'dep-6',
      data: { image: 'v6', status: 'ready' },
    };
    const nodes = [
      dep1,
      oldPod1,
      newPod1,
      dep2,
      dep3,
      blockedPod,
      dep4,
      service,
      dep5,
      oldPod5,
      dep6,
      newPod6,
    ] as any[];

    runSimulationTick({
      state: makeState({ nodes }),
      ticks: 4,
      set,
      get,
      simulationInterval,
    });

    const updated = set.mock.calls[0][0].nodes;
    expect(updated[1].data).toMatchObject({ status: 'pending', pendingTicks: 0, image: 'v2' });
    expect(updated[0].data.rolloutStatus).toBe('Updating 2/2 replicas...');
    expect(updated[3].data).toMatchObject({
      isRollingUpdate: false,
      image: 'v3',
      rolloutStatus: 'Successfully rolled out',
    });
    expect(updated[4].data.isRollingUpdate).toBe(true);
    expect(updated[6].data.isRollingUpdate).toBe(false);
    expect(updated[8].data.rolloutStatus).toBe('Updating 1/1 replicas...');
    expect(updated[10].data).toMatchObject({
      isRollingUpdate: false,
      rolloutStatus: 'Successfully rolled out',
    });
    expect(addActivityLog).toHaveBeenCalledWith('[rollout] Scaling down old replica pod old-1...');
    expect(addActivityLog).toHaveBeenCalledWith('[rollout] Scaling up new replica pod with image v2...');
    expect(addActivityLog).toHaveBeenCalledWith('deployment.apps/dep-2 successfully rolled out');
    expect(addActivityLog).toHaveBeenCalledWith('[rollout] Scaling down old replica pod pod-old-5...');
    expect(addActivityLog).toHaveBeenCalledWith('deployment.apps/done-label successfully rolled out');
  });

  it('pauses simulation and forces broadcasts on monitor errors while treating missing traffic as active', () => {
    const { get, set, simulationInterval } = makeContext();
    const internetNode = { id: 'i1', type: 'Internet', data: {} } as any;
    mocks.classifyNodes.mockReturnValue(emptyClassification({ internetNodes: [internetNode] }));
    mocks.hasMonitorError.mockReturnValueOnce(true);

    runSimulationTick({
      state: makeState({ nodes: [internetNode] }),
      ticks: 4,
      set,
      get,
      simulationInterval,
    });

    expect(mocks.simulateAllResourceLogs.mock.calls[0][3].hasActiveInternetTraffic).toBe(true);
    expect(mocks.loggerError).toHaveBeenCalled();
    expect(mocks.pauseSimulation).toHaveBeenCalledWith(set, simulationInterval);
    expect(mocks.broadcastMetrics.mock.calls[0][2].force).toBe(true);
  });
});
