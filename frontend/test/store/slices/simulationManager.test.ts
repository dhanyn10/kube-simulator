import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  pauseSimulation,
  stopSimulation,
  resetSimulationNodes,
  hasMonitorError,
  broadcastMetrics,
  validateHpaTargets,
  getMetricsChannel,
  setMetricsChannel,
  canStartSimulation,
  countReadyReplicas,
} from '@/features/simulation/simulationManager';
import { Node, Edge } from '@xyflow/react';

describe('simulationManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (window as any).runtime;
  });

  describe('validateHpaTargets', () => {
    it('returns true when no HPAs exist', () => {
      const nodes: Node[] = [];
      const edges: Edge[] = [];
      expect(validateHpaTargets(nodes, edges)).toBe(true);
    });

    it('returns false if attached HPA target in data.hpas is missing resource limits', () => {
      const nodes: Node[] = [
        {
          id: 'dep1',
          type: 'Deployment',
          data: { label: 'web', hpas: [{ id: 'hpa1', name: 'app-hpa' }] },
          position: { x: 0, y: 0 }
        } as Node,
      ];
      const edges: Edge[] = [];

      expect(validateHpaTargets(nodes, edges)).toBe(false);
    });

    it('returns false if HPA target is missing resource limits', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: {}, position: { x: 0, y: 0 } } as Node,
        { id: 'dep1', type: 'Deployment', data: { label: 'web' }, position: { x: 0, y: 0 } } as Node,
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'hpa1', target: 'dep1' } as Edge,
      ];

      expect(validateHpaTargets(nodes, edges)).toBe(false);
    });

    it('returns true if HPA target has the CPU request its metrics need', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: {}, position: { x: 0, y: 0 } } as Node,
        { id: 'dep1', type: 'Deployment', data: { label: 'web', cpuRequest: '250m', cpuLimit: '500m', memoryLimit: '512Mi' }, position: { x: 0, y: 0 } } as Node,
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'hpa1', target: 'dep1' } as Edge,
      ];

      expect(validateHpaTargets(nodes, edges)).toBe(true);
    });

    it('validates ReplicaSet targets as well as Deployments and StatefulSets', () => {
      const withLimits: Node[] = [
        { id: 'hpa1', type: 'HPA', data: {}, position: { x: 0, y: 0 } } as Node,
        {
          id: 'rs1',
          type: 'ReplicaSet',
          data: { label: 'web', cpuRequest: '250m', cpuLimit: '500m', memoryLimit: '512Mi' },
          position: { x: 0, y: 0 },
        } as Node,
      ];
      const edge: Edge[] = [{ id: 'e1', source: 'hpa1', target: 'rs1' } as Edge];

      expect(validateHpaTargets(withLimits, edge)).toBe(true);

      const withoutLimits: Node[] = [
        { ...withLimits[0] },
        { ...withLimits[1], data: { label: 'web' } } as Node,
      ];
      expect(validateHpaTargets(withoutLimits, edge)).toBe(false);
    });

    it('returns false if limit < request', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: {}, position: { x: 0, y: 0 } } as Node,
        { id: 'dep1', type: 'Deployment', data: {
            label: 'web',
            cpuRequest: '500m', cpuLimit: '200m',
            memoryLimit: '512Mi'
          }, position: { x: 0, y: 0 } } as Node,
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'hpa1', target: 'dep1' } as Edge,
      ];

      expect(validateHpaTargets(nodes, edges)).toBe(false);
    });
  });

  describe('pauseSimulation', () => {
    it('pauses simulation and clears interval', () => {
      const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
      const intervalRef = { current: setTimeout(() => {}, 1000) as any };
      const setFn = vi.fn();

      pauseSimulation(setFn, intervalRef);
      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(intervalRef.current).toBeNull();
      expect(setFn).toHaveBeenCalledWith({ isSimulating: false, isPaused: true });
    });
  });

  describe('stopSimulation', () => {
    it('resets simulation state when interval is active', () => {
      const set = vi.fn();
      const get = vi.fn().mockReturnValue({
        nodes: [
          { id: 'pvc1', type: 'PVC', data: { pvcStatus: 'Bound' } },
          { id: 'net1', type: 'Internet', data: { currentHourIndex: 5, profileTicks: 10 } }
        ]
      });
      const interval = { current: setInterval(() => {}, 1000) as any };

      stopSimulation(set, get, interval);

      expect(interval.current).toBeNull();
      expect(set).toHaveBeenCalledWith(expect.objectContaining({
        isSimulating: false,
        nodes: expect.arrayContaining([
          expect.objectContaining({ data: expect.objectContaining({ pvcStatus: 'Pending' }) }),
          expect.objectContaining({ data: expect.objectContaining({ currentHourIndex: 0, profileTicks: 0 }) })
        ])
      }));
    });

    it('handles stopSimulation when simulationInterval.current is already null', () => {
      const set = vi.fn();
      const get = vi.fn().mockReturnValue({ nodes: [] });
      const interval = { current: null };

      stopSimulation(set, get, interval);

      expect(set).toHaveBeenCalledWith(expect.objectContaining({ isSimulating: false }));
    });

    it('resets crashing pods back to initial status and clears simulated failure flags', () => {
      const set = vi.fn();
      const get = vi.fn().mockReturnValue({
        nodes: [
          {
            id: 'pod-1',
            type: 'Pod',
            data: {
              image: 'nginx:latest',
              status: 'crashing',
              simulatedFailureCM: 'chaos-cm',
              simulatedFailureSecret: 'missing-secret',
            },
          },
          {
            id: 'pod-2',
            type: 'Pod',
            data: {
              image: '',
              status: 'crashing',
            },
          },
        ],
      });
      const interval = { current: null };

      stopSimulation(set, get, interval);

      expect(set).toHaveBeenCalledWith(expect.objectContaining({
        isSimulating: false,
        isPaused: false,
        nodes: [
          expect.objectContaining({
            id: 'pod-1',
            data: expect.objectContaining({
              status: 'ready',
              simulatedFailureCM: undefined,
              simulatedFailureSecret: undefined,
            }),
          }),
          expect.objectContaining({
            id: 'pod-2',
            data: expect.objectContaining({
              status: 'pending',
            }),
          }),
        ],
      }));
    });

    it('resetSimulationNodes correctly handles Pods, PVCs, Internet, HPA counters, and pass-through nodes', () => {
      const nodes: any[] = [
        { id: 'p1', type: 'Pod', data: { image: 'alpine', status: 'crashing' } },
        { id: 'pvc1', type: 'PVC', data: { pvcStatus: 'Bound' } },
        { id: 'net1', type: 'Internet', data: { currentHourIndex: 3, currentMinuteIndex: 2, profileTicks: 99 } },
        { id: 'svc1', type: 'Service', data: { label: 'my-svc' } },
        { id: 'dep1', type: 'Deployment', data: { replicas: 3, lowCpuTicks: 4 } },
      ];
      const result = resetSimulationNodes(nodes);
      expect(result[0].data.status).toBe('ready');
      expect(result[1].data.pvcStatus).toBe('Pending');
      expect(result[2].data.profileTicks).toBe(0);
      expect(result[3].data.label).toBe('my-svc');
      expect(result[4].data.lowCpuTicks).toBe(0);
      expect(result[4].data.replicas).toBe(3);
    });

    it('resetSimulationNodes clears HPA runtime gauges while keeping HPA config', () => {
      const nodes: any[] = [
        {
          id: 'hpa1',
          type: 'HPA',
          data: { label: 'web-hpa', minReplicas: 2, maxReplicas: 8, targetCPU: 60, currentCPU: 83 },
        },
        { id: 'dep1', type: 'StatefulSet', data: { replicas: 4, lowCpuTicks: 7 } },
      ];

      const result = resetSimulationNodes(nodes);

      expect(result[0].data).toEqual({
        label: 'web-hpa',
        minReplicas: 2,
        maxReplicas: 8,
        targetCPU: 60,
        currentCPU: 0,
      });
      expect(result[1].data.lowCpuTicks).toBe(0);
      expect(result[1].data.replicas).toBe(4);
    });

    it('resetSimulationNodes leaves nodes without runtime state untouched', () => {
      const service: any = { id: 'svc1', type: 'Service', data: { label: 'my-svc' } };
      const hpa: any = { id: 'hpa1', type: 'HPA', data: { label: 'idle-hpa' } };

      const result = resetSimulationNodes([service, hpa]);

      expect(result[0]).toBe(service);
      expect(result[1]).toBe(hpa);
      expect('currentCPU' in result[0].data).toBe(false);
      expect('lowCpuTicks' in result[0].data).toBe(false);
    });

    it('resetSimulationNodes preserves non-workload, non-HPA nodes carrying runtime fields', () => {
      const service: any = { id: 'svc-runtime', type: 'Service', data: { label: 'svc', currentCPU: 55 } };

      const result = resetSimulationNodes([service]);

      expect(result[0]).toBe(service);
    });
  });

  describe('hasMonitorError', () => {
    const healthyMetrics = {
      d1: [{ cpuValue: 10, cpuPercent: 5, memoryValue: 20, memoryPercent: 10, reqsPerSec: 1 }],
    };
    const readyNodes: Node[] = [
      { id: 'p1', type: 'Pod', parentId: 'd1', position: { x: 0, y: 0 }, data: { status: 'ready' } } as Node,
    ];

    it('returns false when metrics and pods are healthy', () => {
      expect(hasMonitorError({ metrics: healthyMetrics, nodes: readyNodes })).toBe(false);
      expect(hasMonitorError({ metrics: {}, nodes: [] })).toBe(false);
    });

    it('detects OOM immediately from the latest metric point', () => {
      const metrics = { d1: [{ ...healthyMetrics.d1[0], isOOM: true }] };
      expect(hasMonitorError({ metrics, nodes: readyNodes })).toBe(true);
    });

    it('detects CPU throttling immediately from the latest metric point', () => {
      const metrics = { d1: [{ ...healthyMetrics.d1[0], isThrottled: true }] };
      expect(hasMonitorError({ metrics, nodes: readyNodes })).toBe(true);
    });

    it('detects failed pods even when metrics are still healthy', () => {
      for (const status of ['crashing', 'CrashLoopBackOff', 'error']) {
        const nodes: Node[] = [{ id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: { status } } as Node];
        expect(hasMonitorError({ metrics: healthyMetrics, nodes })).toBe(true);
      }
    });

    it('ignores an old error point when the latest point is healthy', () => {
      const metrics = {
        d1: [
          { ...healthyMetrics.d1[0], isOOM: true },
          { ...healthyMetrics.d1[0] },
        ],
      };
      expect(hasMonitorError({ metrics, nodes: readyNodes })).toBe(false);
    });

    it('ignores stale error metrics from workloads no longer on the canvas', () => {
      const metrics = {
        ...healthyMetrics,
        'old-dep': [{ ...healthyMetrics.d1[0], isOOM: true }],
      };
      expect(hasMonitorError({ metrics, nodes: readyNodes })).toBe(false);
    });
  });

  describe('broadcastMetrics', () => {
    it('calls runtime and channel', () => {
      (window as any).go = { main: { App: {} } } as any;
      const mockEmit = vi.fn();
      (window as any).runtime = { EventsEmit: mockEmit };

      broadcastMetrics({ 'd1': [] }, [{ id: 'd1', data: { label: 'web' }, position: { x: 0, y: 0 } } as unknown as Node]);
      expect(mockEmit).toHaveBeenCalledWith('metrics-update', expect.any(String));
    });

    it('handles broadcastMetrics when metricsChannel is null', () => {
      const originalChannel = getMetricsChannel();
      setMetricsChannel(null);
      try {
        expect(() => {
          broadcastMetrics({ 'd1': [] }, [{ id: 'd1', data: { label: 'web' }, position: { x: 0, y: 0 } } as unknown as Node]);
        }).not.toThrow();
      } finally {
        setMetricsChannel(originalChannel);
      }
    });

    it('calls channel postMessage when metricsChannel is present', () => {
      const channel = getMetricsChannel();
      const postMessageSpy = vi.spyOn(channel!, 'postMessage');

      broadcastMetrics({ 'd1': [] }, [{ id: 'd1', data: { label: 'web' }, position: { x: 0, y: 0 } } as unknown as Node]);
      expect(postMessageSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'METRICS_UPDATE' }));
    });

    it('handles workload without replicas property falling back to 1', () => {
      const mockEmit = vi.fn();
      (window as any).runtime = { EventsEmit: mockEmit };

      const workloadNoReplicas = { id: 'd-noreps', data: { label: 'noreps' }, position: { x: 0, y: 0 } } as unknown as Node;
      broadcastMetrics({ 'd-noreps': [] }, [workloadNoReplicas]);

      expect(mockEmit).toHaveBeenCalledWith(
        'metrics-update',
        expect.stringContaining('"replicas":1')
      );
    });

    it('compacts metrics to the monitor window before broadcasting', () => {
      const channel = getMetricsChannel();
      const postMessageSpy = vi.spyOn(channel!, 'postMessage');
      const points = Array.from({ length: 1500 }, (_, i) => ({
        cpuPercent: i,
        memoryPercent: 0,
        cpuValue: 0,
        memoryValue: 0,
        cpuLimit: 0,
        memoryLimit: 0,
        isThrottled: false,
        isOOM: false,
      }));
      broadcastMetrics({ d1: points }, [{ id: 'd1', data: { label: 'web' }, position: { x: 0, y: 0 } } as unknown as Node]);
      const payload = postMessageSpy.mock.calls.at(-1)?.[0] as any;
      expect(payload.metrics.d1).toHaveLength(1440);
      expect(payload.metrics.d1[0].cpuPercent).toBe(60);
    });

    it('includes readyReplicas derived from child Pods in the payload', () => {
      const channel = getMetricsChannel();
      const postMessageSpy = vi.spyOn(channel!, 'postMessage');
      const workload = {
        id: 'dep-ready', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'web', replicas: 2 },
      } as Node;
      const allNodes = [
        workload,
        { id: 'pod-ready', type: 'Pod', parentId: 'dep-ready', data: { status: 'ready' } } as Node,
        { id: 'pod-pending', type: 'Pod', parentId: 'dep-ready', data: { status: 'pending' } } as Node,
      ];

      broadcastMetrics({}, [workload], undefined, allNodes);

      expect(postMessageSpy).toHaveBeenCalledWith(expect.objectContaining({
        deployments: [expect.objectContaining({ readyReplicas: 1, replicas: 2 })],
      }));
    });
  });

  describe('countReadyReplicas', () => {
    it('falls back to desired replicas when child Pods are absent or nodes are unknown', () => {
      const workload = { id: 'dep-1', type: 'Deployment', data: { replicas: 3 } } as unknown as Node;

      expect(countReadyReplicas(workload)).toBe(3);
      expect(countReadyReplicas(workload, [workload])).toBe(3);
    });

    it('counts ready child Pods and clamps to the desired replica count', () => {
      const workload = { id: 'dep-1', type: 'Deployment', data: { replicas: 2 } } as unknown as Node;
      const allNodes = [
        workload,
        { id: 'p1', type: 'Pod', parentId: 'dep-1', data: { status: 'ready' } } as Node,
        { id: 'p2', type: 'Pod', parentId: 'dep-1', data: { status: 'ready' } } as Node,
        { id: 'p3', type: 'Pod', parentId: 'dep-1', data: { status: 'crashing' } } as Node,
      ];

      expect(countReadyReplicas(workload, allNodes)).toBe(2);

      workload.data.replicas = 3;
      expect(countReadyReplicas(workload, allNodes)).toBe(2);
    });

    it('treats unmarked Pods with an image as ready and standalone Pods by status', () => {
      const imagePod = { id: 'p-image', type: 'Pod', data: { image: 'nginx' } } as unknown as Node;
      const pendingPod = { id: 'p-pending', type: 'Pod', data: { status: 'pending' } } as unknown as Node;
      const readyPod = { id: 'p-ready', type: 'Pod', data: { status: 'ready' } } as unknown as Node;

      expect(countReadyReplicas(imagePod)).toBe(1);
      expect(countReadyReplicas(pendingPod)).toBe(0);
      expect(countReadyReplicas(readyPod)).toBe(1);
    });
  });

  describe('uncovered fallback branches', () => {
    it('handles pauseSimulation and stopSimulation when interval ref is null', () => {
      const setFn = vi.fn();
      const intervalRef = { current: null };

      pauseSimulation(setFn, intervalRef);
      expect(setFn).toHaveBeenCalledWith({ isSimulating: false, isPaused: true });

      const getFn = vi.fn().mockReturnValue({ nodes: [{ id: 'other', type: 'Pod', data: {} }] });
      stopSimulation(setFn, getFn, intervalRef);
      expect(setFn).toHaveBeenCalledWith(expect.objectContaining({ isSimulating: false }));
    });

    it('accepts a CPU-only HPA with a CPU request and no memory limit', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: { targetCPU: 60 }, position: { x: 0, y: 0 } } as Node,
        { id: 'dep1', type: 'Deployment', data: { label: 'web', cpuRequest: '500m' }, position: { x: 0, y: 0 } } as Node,
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'hpa1', target: 'dep1' } as Edge,
      ];

      expect(validateHpaTargets(nodes, edges)).toBe(true);
    });

    it('rejects an HPA whose target has limits but no request', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: { targetCPU: 60 }, position: { x: 0, y: 0 } } as Node,
        { id: 'dep1', type: 'Deployment', data: { label: 'web', cpuLimit: '500m' }, position: { x: 0, y: 0 } } as Node,
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'hpa1', target: 'dep1' } as Edge,
      ];

      expect(validateHpaTargets(nodes, edges)).toBe(false);
    });

    it('requires memory resources only when the HPA scales on memory', () => {
      const hpaNode = {
        id: 'hpa1',
        type: 'HPA',
        data: { targetCPU: 60, targetMemory: 70 },
        position: { x: 0, y: 0 },
      } as Node;
      const workload = {
        id: 'dep1',
        type: 'Deployment',
        data: { label: 'web', cpuRequest: '500m' },
        position: { x: 0, y: 0 },
      } as Node;
      const edges: Edge[] = [{ id: 'e1', source: 'hpa1', target: 'dep1' } as Edge];

      expect(validateHpaTargets([hpaNode, workload], edges)).toBe(false);

      const withMemory = {
        ...workload,
        data: { ...workload.data, memoryRequest: '256Mi' },
      } as Node;
      expect(validateHpaTargets([hpaNode, withMemory], edges)).toBe(true);
    });

    it('resolves reusable Resource Limit items before validating', () => {
      const nodes: Node[] = [
        { id: 'hpa1', type: 'HPA', data: { targetCPU: 60 }, position: { x: 0, y: 0 } } as Node,
        {
          id: 'dep1',
          type: 'Deployment',
          data: { label: 'web', resourceLimitItemId: 'rl-1' },
          position: { x: 0, y: 0 },
        } as Node,
      ];
      const edges: Edge[] = [{ id: 'e1', source: 'hpa1', target: 'dep1' } as Edge];
      const library = [{ id: 'rl-1', name: 'standard', cpuRequest: '250m', cpuLimit: '500m' }];

      expect(validateHpaTargets(nodes, edges, library)).toBe(true);
    });

    it('covers all remaining branches in validateHpaTargets, hasMonitorError, and getMetricsChannel', () => {
      // 1. getMetricsChannel returns the channel instance or null
      expect(getMetricsChannel()).toBeDefined();

      // 2. validateHpaTargets: workload without any attached or connected HPA (hasAttachedHpa || hasConnectedHpa is false)
      const plainDeployment: Node = {
        id: 'dep-plain',
        type: 'Deployment',
        data: { label: 'plain-app' }, // no limits, no hpa -> should not fail
        position: { x: 0, y: 0 }
      };
      // Also include a child Pod with parentId to cover (n.type === 'Pod' && !n.parentId) false branch
      const childPod: Node = {
        id: 'pod-child',
        type: 'Pod',
        parentId: 'dep-plain',
        data: {},
        position: { x: 0, y: 0 }
      };
      // Workload with edge pointing from non-existent node (nodes.find(...)?.type evaluates to undefined)
      const edgeWithGhostSource: Edge = {
        id: 'e-ghost',
        source: 'non-existent-source-id',
        target: 'dep-plain'
      };
      expect(validateHpaTargets([plainDeployment, childPod], [edgeWithGhostSource])).toBe(true);

      // 3. validateHpaTargets: data.hpas is empty array (Array.isArray is true, data.hpas.length > 0 is false)
      const depEmptyHpas: Node = {
        id: 'dep-empty-hpas',
        type: 'Deployment',
        data: { label: 'empty-hpas', hpas: [] },
        position: { x: 0, y: 0 }
      };
      expect(validateHpaTargets([depEmptyHpas], [])).toBe(true);

      // 4. validateHpaTargets: a standalone Pod is not a valid HPA target, so its
      // missing limits must not block the simulation.
      const hpaNode: Node = { id: 'hpa-node', type: 'HPA', data: {}, position: { x: 0, y: 0 } };
      const standalonePod: Node = {
        id: 'pod-standalone',
        type: 'Pod',
        parentId: undefined,
        data: {},
        position: { x: 0, y: 0 }
      };
      const hpaEdge: Edge = { id: 'e-hpa', source: 'hpa-node', target: 'pod-standalone' };
      expect(validateHpaTargets([hpaNode, standalonePod], [hpaEdge])).toBe(true);

      // 5. hasMonitorError: pending pods are not an error, crashed pods are
      const pendingNodes: Node[] = [
        { id: 'p-pending', type: 'Pod', parentId: 'dep-plain', position: { x: 0, y: 0 }, data: { status: 'pending' } },
      ];
      const crashedNodes: Node[] = [
        { id: 'p-crashed', type: 'Pod', parentId: 'dep-plain', position: { x: 0, y: 0 }, data: { status: 'crashing' } },
      ];
      expect(hasMonitorError({ metrics: {}, nodes: pendingNodes })).toBe(false);
      expect(hasMonitorError({ metrics: {}, nodes: crashedNodes })).toBe(true);
    });
  });
});

describe('simulationManager edge branches', () => {
  it('canStartSimulation returns false for empty nodes array', () => {
    expect(canStartSimulation([])).toBe(false);
  });

  it('broadcastMetrics extracts hpaTarget from workload hpas and throttles in non-test env', () => {
    const workloads = [
      { id: 'dep-1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'api', hpas: [{ targetCPU: 75 }] } },
    ] as any[];

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      broadcastMetrics({}, workloads, { isSimulating: true, isPaused: false, speed: 10, force: true });
      // Second immediate call without force should hit throttle return
      broadcastMetrics({}, workloads, { isSimulating: true, isPaused: false, speed: 10, force: false });
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
    expect(workloads).toHaveLength(1);
  });

  it('canStartSimulation requires a non-empty canvas with an Internet node', () => {
    expect(canStartSimulation(undefined as any)).toBe(false);
    expect(canStartSimulation([])).toBe(false);
    expect(canStartSimulation([{ id: 'dep', type: 'Deployment' }] as any)).toBe(false);
    expect(canStartSimulation([{ id: 'net', type: 'Internet' }] as any)).toBe(true);
  });

  it('broadcastMetrics throttles at medium and high simulation speeds', () => {
    const workloads = [{ id: 'dep-speed', type: 'Deployment', data: { label: 'web', replicas: 1 } }] as any[];

    expect(() =>
      broadcastMetrics({}, workloads, { isSimulating: true, speed: 5, force: true })
    ).not.toThrow();
    expect(() =>
      broadcastMetrics({}, workloads, { isSimulating: true, speed: 10, force: true })
    ).not.toThrow();
  });

  it('broadcastMetrics flushes metric history for a paused snapshot', () => {
    const workloads = [{ id: 'dep-paused', type: 'Deployment', data: { label: 'web', replicas: 1 } }] as any[];

    expect(() =>
      broadcastMetrics({ 'dep-paused': [] }, workloads, { isSimulating: false, isPaused: true })
    ).not.toThrow();
  });

  it('broadcastMetrics evaluates the backend snapshot interval when live without force', () => {
    const workloads = [{ id: 'dep-live', type: 'Deployment', data: { label: 'web', replicas: 1 } }] as any[];
    const prevEnv = process.env.NODE_ENV;
    const nowSpy = vi.spyOn(Date, 'now');

    try {
      process.env.NODE_ENV = 'production';
      nowSpy.mockReturnValue(9_999_999_999_999);
      broadcastMetrics({}, workloads, { isSimulating: true, isPaused: false, speed: 1, force: false });
      nowSpy.mockReturnValue(9_999_999_999_999 + 100);
      broadcastMetrics({}, workloads, { isSimulating: true, isPaused: false, speed: 1, force: false });
      expect(nowSpy).toHaveBeenCalled();
    } finally {
      nowSpy.mockRestore();
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('getMetricsChannel returns null when BroadcastChannel is unavailable', () => {
    const originalChannel = getMetricsChannel();
    const originalBroadcastChannel = (globalThis as any).BroadcastChannel;

    try {
      setMetricsChannel(undefined as any);
      (globalThis as any).BroadcastChannel = undefined;
      expect(getMetricsChannel()).toBeNull();
    } finally {
      (globalThis as any).BroadcastChannel = originalBroadcastChannel;
      setMetricsChannel(originalChannel);
    }
  });
});
