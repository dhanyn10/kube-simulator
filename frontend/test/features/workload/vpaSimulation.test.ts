import { beforeEach, describe, expect, it } from 'vitest';
import { handleVpaRecommendation, hasVpaTarget } from '@/domain/k8s/vpaSimulation';
import {
  VPA_SAMPLE_WINDOW,
  clearVpaHistory,
  getVpaSamples,
  recordVpaSample,
} from '@/domain/k8s/vpaRecommendation';

const makeDeployment = (data: Record<string, any> = {}) => ({
  id: 'dep-1',
  type: 'Deployment',
  position: { x: 0, y: 0 },
  data: { label: 'web', ...data },
});

const makeCtx = (
  dep: any,
  options: { ticks?: number; nodes?: any[]; edges?: any[] } = {}
): any => ({
  nodes: options.nodes ?? [dep],
  edges: options.edges ?? [],
  activeSimulationEdges: [],
  updatedNodes: [dep],
  newMetrics: {},
  ticks: options.ticks ?? 0,
  nodeMap: new Map([[dep.id, dep]]),
  resourceLimitItems: [],
});

describe('handleVpaRecommendation', () => {
  beforeEach(() => {
    clearVpaHistory();
  });

  it('skips workloads without a VPA (no samples, no writes)', () => {
    const dep = makeDeployment();
    const ctx = makeCtx(dep, { ticks: 5 });

    expect(handleVpaRecommendation(dep, ctx, 250, 300)).toBe(false);
    expect(getVpaSamples(dep.id)).toHaveLength(0);
    expect((ctx.updatedNodes[0].data as any).vpaRecommendedCpu).toBeUndefined();
  });

  it('records samples every tick but only writes a recommendation on the update interval', () => {
    const dep = makeDeployment({ vpas: [{ id: 'v1' }] });

    const early = makeCtx(dep, { ticks: 3 });
    expect(handleVpaRecommendation(dep, early, 250, 300)).toBe(false);
    expect(getVpaSamples(dep.id)).toHaveLength(1);
    expect((early.updatedNodes[0].data as any).vpaRecommendedCpu).toBeUndefined();

    const onInterval = makeCtx(dep, { ticks: 5 });
    expect(handleVpaRecommendation(dep, onInterval, 250, 300)).toBe(true);
    const data = onInterval.updatedNodes[0].data as any;
    expect(data.vpaRecommendedCpu).toBe('250m');
    expect(data.vpaRecommendedMemory).toBe('300Mi');
    expect(data.vpaSampleCount).toBe(2);
    expect(data.vpaAppliedCpuRequest).toBeUndefined();
  });

  it('applies recommendations to runtime requests for Auto and Recreate profiles', () => {
    const autoDep = {
      ...makeDeployment({ vpas: [{ id: 'v-aut', updateMode: 'Auto' }] }),
      id: 'dep-auto',
    };
    const autoCtx = makeCtx(autoDep, { ticks: 5 });
    expect(handleVpaRecommendation(autoDep as any, autoCtx, 250, 300)).toBe(true);
    expect((autoCtx.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('250m');
    expect((autoCtx.updatedNodes[0].data as any).vpaAppliedMemoryRequest).toBe('300Mi');

    const updated = autoCtx.updatedNodes[0];
    const second = makeCtx(updated, { ticks: 10 });
    expect(handleVpaRecommendation(updated, second, 500, 600)).toBe(true);
    expect((second.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('500m');

    const recreateDep = {
      ...makeDeployment({ vpas: [{ id: 'v-rec', updateMode: 'Recreate' }] }),
      id: 'dep-recreate',
    };
    const recreateCtx = makeCtx(recreateDep, { ticks: 5 });
    expect(handleVpaRecommendation(recreateDep as any, recreateCtx, 300, 350)).toBe(true);
    expect((recreateCtx.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('300m');
  });

  it('applies Initial mode once and keeps the first applied request', () => {
    const dep = makeDeployment({ vpas: [{ id: 'v1', updateMode: 'Initial' }] });
    const first = makeCtx(dep, { ticks: 5 });
    expect(handleVpaRecommendation(dep as any, first, 250, 300)).toBe(true);
    expect((first.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('250m');

    const updated = first.updatedNodes[0];
    const second = makeCtx(updated, { ticks: 10 });
    expect(handleVpaRecommendation(updated, second, 500, 600)).toBe(true);
    expect((second.updatedNodes[0].data as any).vpaRecommendedCpu).toBe('500m');
    expect((second.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('250m');
  });

  it('clamps applied VPA requests to configured resource limits', () => {
    const dep = makeDeployment({
      vpas: [{ id: 'v1', updateMode: 'Auto' }],
      resourceLimits: [{
        id: 'rl-1',
        name: 'limits',
        cpuRequest: '100m',
        cpuLimit: '200m',
        memoryRequest: '128Mi',
        memoryLimit: '256Mi',
      }],
    });
    const ctx = makeCtx(dep, { ticks: 5 });
    expect(handleVpaRecommendation(dep as any, ctx, 500, 400)).toBe(true);
    expect((ctx.updatedNodes[0].data as any).vpaRecommendedCpu).toBe('500m');
    expect((ctx.updatedNodes[0].data as any).vpaAppliedCpuRequest).toBe('200m');
    expect((ctx.updatedNodes[0].data as any).vpaAppliedMemoryRequest).toBe('256Mi');
  });

  it('detects a connected VPA node and writes a recommendation', () => {
    const dep = makeDeployment();
    const vpaNode = { id: 'vpa-1', type: 'VPA', position: { x: 0, y: 0 }, data: {} };
    const ctx = makeCtx(dep, {
      ticks: 5,
      nodes: [dep, vpaNode],
      edges: [{ id: 'e1', source: 'vpa-1', target: 'dep-1' }],
    });

    expect(handleVpaRecommendation(dep, ctx, 100, 200)).toBe(true);
    expect((ctx.updatedNodes[0].data as any).vpaRecommendedCpu).toBe('100m');
  });

  it('returns false when the recommendation and sample count are unchanged', () => {
    const dep = makeDeployment({ vpas: [{ id: 'v1' }] });
    for (let i = 0; i < VPA_SAMPLE_WINDOW; i += 1) {
      recordVpaSample(dep.id, { t: i, cpuMilli: 100, memMiB: 200 });
    }

    const first = makeCtx(dep, { ticks: 250 });
    expect(handleVpaRecommendation(dep, first, 100, 200)).toBe(true);

    const updated = first.updatedNodes[0];
    const second = makeCtx(updated, { ticks: 255 });
    expect(handleVpaRecommendation(updated, second, 100, 200)).toBe(false);
  });

  it('ignores non-scale-target workloads (e.g. a bare Pod)', () => {
    const pod = {
      id: 'pod-1',
      type: 'Pod',
      position: { x: 0, y: 0 },
      data: { label: 'web-pod', vpas: [{ id: 'v1' }] },
    };
    const ctx = makeCtx(pod, { ticks: 5 });

    expect(hasVpaTarget(pod as any, ctx)).toBe(false);
    expect(handleVpaRecommendation(pod as any, ctx, 250, 300)).toBe(false);
    expect(getVpaSamples(pod.id)).toHaveLength(0);
  });

  it('covers the fallback branches of VPA target detection', () => {
    // Missing type falls back to the empty-string check.
    const noType = { id: 'dep-no-type', type: '', data: { vpas: [{ id: 'v1' }] } };
    expect(hasVpaTarget(noType as any, { nodes: [noType], edges: [] } as any)).toBe(false);

    // ctx.nodes is undefined -> fall back to ctx.updatedNodes.
    const dep = makeDeployment();
    const vpaNode = { id: 'vpa-1', type: 'VPA', data: {} };
    const ctxWithoutNodes = {
      updatedNodes: [dep, vpaNode],
      edges: [{ source: 'vpa-1', target: 'dep-1' }],
    } as any;
    expect(hasVpaTarget(dep as any, ctxWithoutNodes)).toBe(true);

    // ctx.edges is undefined -> treated as no connections.
    expect(hasVpaTarget(dep as any, { nodes: [dep] } as any)).toBe(false);

    // Both ctx.nodes and ctx.updatedNodes are missing -> empty node list fallback.
    expect(hasVpaTarget(dep as any, { edges: [] } as any)).toBe(false);

    // Edge points at a node that is not on the canvas -> optional-chain undefined.
    expect(
      hasVpaTarget(dep as any, {
        nodes: [dep],
        edges: [{ source: 'dep-1', target: 'ghost' }],
      } as any)
    ).toBe(false);

    // Edge unrelated to the workload -> resolveOtherNodeId returns null.
    expect(
      hasVpaTarget(dep as any, {
        nodes: [dep, { id: 'svc-1', type: 'Service', data: {} }],
        edges: [{ source: 'svc-1', target: 'other' }],
      } as any)
    ).toBe(false);
  });
});
