import { describe, it, expect } from 'vitest';
import type { Node } from '@xyflow/react';
import {
  clearAllNodeRuntime,
  getNodeRuntime,
  setNodeRuntime,
  subscribeNodeRuntime,
} from '@/domain/k8s/simulationRuntimeStore';
import { canvasRuntimeStore } from '@/domain/k8s/simulationRuntimeStore';
import { updateInternetTraffic, calculateIncomingTraffic, handleHpaScaling, processWorkloadSimulation } from '@/features/simulation';
import { handleVpaRecommendation } from '@/domain/k8s/vpaSimulation';
import { clearVpaHistory } from '@/domain/k8s/vpaRecommendation';
import type { SimulationContext } from '@/domain/k8s/simulationContext';

const makeNode = (id: string, type: string, data: Record<string, any> = {}): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data: { label: id, ...data },
} as Node);

describe('simulationRuntimeStore', () => {
  it('notifies only node subscribers and avoids duplicate updates', () => {
    const nodeEvents: number[] = [];
    const otherEvents: number[] = [];
    const unsub = subscribeNodeRuntime('node-a', () => nodeEvents.push(1));
    const unsubOther = subscribeNodeRuntime('node-b', () => otherEvents.push(1));

    const first = setNodeRuntime('node-a', { currentCPU: 40 });
    const same = setNodeRuntime('node-a', { currentCPU: 40 });

    expect(same).toBe(first);
    expect(nodeEvents).toHaveLength(1);
    expect(otherEvents).toHaveLength(0);

    unsub();
    unsubOther();
    clearAllNodeRuntime();
    expect(getNodeRuntime('node-a')).toBeUndefined();
  });
});

describe('simulation runtime store mode', () => {
  it('writes internet traffic to the runtime store and routes using it', () => {
    const internet = makeNode('net-rt', 'Internet', { traffic: 1000 });
    const dep = makeNode('dep-rt', 'Deployment', { replicas: 1, status: 'ready' });
    const edge = { id: 'e-rt', source: 'net-rt', target: 'dep-rt' };
    const ctx = {
      nodes: [internet, dep],
      updatedNodes: [{ ...internet, data: { ...internet.data } }],
      internetNodes: [internet],
      ticks: 4,
      internetReachableMap: new Map([['net-rt', new Set(['net-rt', 'dep-rt'])]]),
      reachableWorkloadCount: new Map(),
      childPodMap: new Map(),
      nodeMap: new Map([['net-rt', internet], ['dep-rt', dep]]),
      edgeMap: new Map([['net-rt', [edge]]]),
      runtimeStore: canvasRuntimeStore,
      get: () => ({ simulationSpeed: 1 }),
    } as unknown as SimulationContext;

    const result = updateInternetTraffic(internet, ctx);

    expect(result.traffic).toBe(1000);
    expect(getNodeRuntime('net-rt')?.currentTraffic).toBe(1000);
    expect(ctx.updatedNodes[0].data.currentTraffic).toBeUndefined();
    expect(calculateIncomingTraffic(dep, ctx).traffic).toBe(1000);
  });

  it('keeps HPA stabilization and currentCPU out of node.data', () => {
    const dep = makeNode('dep-hpa-rt', 'Deployment', { replicas: 3 });
    const hpa = makeNode('hpa-rt', 'HPA', { targetCPU: 50, minReplicas: 1, maxReplicas: 5 });
    const ctx = {
      nodes: [dep, hpa],
      updatedNodes: [dep, hpa],
      edges: [{ id: 'e-hpa-rt', source: 'hpa-rt', target: 'dep-hpa-rt' }],
      targetEdgeMap: new Map([['dep-hpa-rt', [{ id: 'e-hpa-rt', source: 'hpa-rt', target: 'dep-hpa-rt' }]]]),
      ticks: 4,
      newMetrics: {},
      nodeMap: new Map([['dep-hpa-rt', dep], ['hpa-rt', hpa]]),
      nodeIndexMap: new Map([['dep-hpa-rt', 0], ['hpa-rt', 1]]),
      runtimeStore: canvasRuntimeStore,
      get: () => ({ addActivityLog: () => {} }),
    } as unknown as SimulationContext;

    const changed = handleHpaScaling(dep, 10, ctx);

    expect(changed).toBe(false);
    expect(getNodeRuntime('dep-hpa-rt')?.lowCpuTicks).toBe(1);
    expect(getNodeRuntime('hpa-rt')?.currentCPU).toBe(10);
    expect(ctx.updatedNodes[0].data.lowCpuTicks).toBeUndefined();
    expect(ctx.updatedNodes[1].data.currentCPU).toBeUndefined();
  });

  it('writes VPA recommendations to the runtime store without structural changes', () => {
    clearVpaHistory();
    const dep = makeNode('dep-vpa-rt', 'Deployment', {
      replicas: 1,
      vpas: [{ id: 'vpa-1' }],
    });
    const ctx = {
      nodes: [dep],
      updatedNodes: [dep],
      edges: [],
      ticks: 5,
      newMetrics: {},
      nodeMap: new Map([['dep-vpa-rt', dep]]),
      runtimeStore: canvasRuntimeStore,
    } as unknown as SimulationContext;

    expect(handleVpaRecommendation(dep, ctx, 250, 300)).toBe(true);
    expect(getNodeRuntime('dep-vpa-rt')?.vpaRecommendedCpu).toBe('250m');
    expect(ctx.updatedNodes[0].data.vpaRecommendedCpu).toBeUndefined();

    // processWorkloadSimulation ignores runtime-only VPA writes as structural changes.
    const result = processWorkloadSimulation(dep, ctx);
    expect(result.hasChanges).toBe(false);
  });

  it('writes Auto VPA applied requests to the runtime store without node data churn', () => {
    clearVpaHistory();
    const dep = makeNode('dep-vpa-auto-rt', 'Deployment', {
      replicas: 1,
      vpas: [{ id: 'vpa-auto', updateMode: 'Auto' }],
    });
    const ctx = {
      nodes: [dep],
      updatedNodes: [dep],
      edges: [],
      ticks: 5,
      newMetrics: {},
      nodeMap: new Map([['dep-vpa-auto-rt', dep]]),
      runtimeStore: canvasRuntimeStore,
    } as unknown as SimulationContext;

    expect(handleVpaRecommendation(dep, ctx, 250, 300)).toBe(true);
    expect(getNodeRuntime('dep-vpa-auto-rt')?.vpaAppliedCpuRequest).toBe('250m');
    expect(getNodeRuntime('dep-vpa-auto-rt')?.vpaAppliedMemoryRequest).toBe('300Mi');
    expect(ctx.updatedNodes[0].data.vpaAppliedCpuRequest).toBeUndefined();
  });
});
