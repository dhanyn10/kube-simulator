import { beforeEach, describe, expect, it } from 'vitest';
import {
  VPA_SAMPLE_WINDOW,
  clearVpaHistory,
  formatRecommendedCpu,
  formatRecommendedMemory,
  getVpaSamples,
  hydrateVpaHistory,
  recommendFromSamples,
  recordVpaSample,
  serializeVpaHistory,
  type VpaSample,
} from '@/domain/k8s/vpaRecommendation';
import { hasVpaTarget } from '@/domain/k8s/vpaSimulation';

const sample = (t: number, cpuMilli: number, memMiB: number): VpaSample => ({ t, cpuMilli, memMiB });

describe('vpaRecommendation', () => {
  beforeEach(() => {
    clearVpaHistory();
  });

  it('returns an empty recommendation when there are no samples', () => {
    expect(recommendFromSamples([], 10)).toEqual({ cpuMilli: 0, memMiB: 0, samples: 0 });
  });

  it('trims the in-memory ring buffer to the configured window', () => {
    for (let i = 0; i < VPA_SAMPLE_WINDOW + 20; i += 1) {
      recordVpaSample('dep-1', sample(i, 100, 128));
    }
    const samples = getVpaSamples('dep-1');
    expect(samples).toHaveLength(VPA_SAMPLE_WINDOW);
    expect(samples[0].t).toBe(20);
  });

  it('recommends a high quantile of recent usage', () => {
    const samples = [100, 150, 200, 250, 300].map((cpu, i) => sample(i, cpu, cpu * 2));
    const rec = recommendFromSamples(samples, 4);
    expect(rec.samples).toBe(5);
    expect(rec.cpuMilli).toBeGreaterThanOrEqual(250);
    expect(rec.memMiB).toBeGreaterThanOrEqual(500);
  });

  it('weights recent samples over old ones via exponential decay', () => {
    // Eight recent low samples vs one old high sample. Without decay the P90
    // would be pulled to the old spike; decay keeps the recommendation low.
    const samples = [
      sample(0, 1000, 2048),
      ...Array.from({ length: 8 }, (_, i) => sample(120, 100 + i, 128)),
    ];
    const rec = recommendFromSamples(samples, 120);
    expect(rec.cpuMilli).toBeLessThan(500);
    expect(rec.memMiB).toBeLessThan(2048);
  });

  it('falls back to the largest sample when every decay weight underflows to zero', () => {
    const rec = recommendFromSamples([sample(-2_000_000, 700, 900)], 2_000_000);
    expect(rec.cpuMilli).toBe(700);
    expect(rec.memMiB).toBe(900);
  });

  it('falls back to the largest sample when sample weights are non-finite', () => {
    const rec = recommendFromSamples([{ t: Number.NaN, cpuMilli: 500, memMiB: 700 }], 10);
    expect(rec.cpuMilli).toBe(500);
    expect(rec.memMiB).toBe(700);
  });

  it('uses zero fallback when non-finite weights leave no sampled value to return', () => {
    const nonFiniteWeightSample = {
      t: Number.NaN,
      cpuMilli: undefined,
      memMiB: undefined,
    } as unknown as VpaSample;
    expect(recommendFromSamples([nonFiniteWeightSample], 10)).toEqual({
      cpuMilli: 1,
      memMiB: 1,
      samples: 1,
    });

    const underflowWeightSample = {
      t: Number.NEGATIVE_INFINITY,
      cpuMilli: undefined,
      memMiB: undefined,
    } as unknown as VpaSample;
    expect(recommendFromSamples([underflowWeightSample], 10)).toEqual({
      cpuMilli: 1,
      memMiB: 1,
      samples: 1,
    });
  });

  it('ignores missing, non-array, and empty persisted history entries', () => {
    hydrateVpaHistory(null);
    hydrateVpaHistory(undefined);
    hydrateVpaHistory({
      invalid: 'not-an-array' as unknown as VpaSample[],
      empty: [],
      valid: [sample(1, 100, 128)],
    });

    expect(getVpaSamples('invalid')).toEqual([]);
    expect(getVpaSamples('empty')).toEqual([]);
    expect(getVpaSamples('valid')).toEqual([sample(1, 100, 128)]);
  });

  it('formats Kubernetes quantity strings', () => {
    expect(formatRecommendedCpu(250)).toBe('250m');
    expect(formatRecommendedMemory(256)).toBe('256Mi');
  });

  it('serializes and hydrates history, trimming oversized series', () => {
    recordVpaSample('dep-1', sample(1, 100, 128));
    const serialized = serializeVpaHistory();
    expect(serialized['dep-1']).toHaveLength(1);

    clearVpaHistory();
    hydrateVpaHistory(serialized);
    expect(getVpaSamples('dep-1')).toHaveLength(1);

    const oversized = { 'dep-2': Array.from({ length: VPA_SAMPLE_WINDOW + 10 }, (_, i) => sample(i, 1, 1)) };
    hydrateVpaHistory(oversized);
    expect(getVpaSamples('dep-2')).toHaveLength(VPA_SAMPLE_WINDOW);
  });
});

describe('hasVpaTarget', () => {
  const ctx = (nodes: any[], edges: any[] = []) => ({ nodes, edges, updatedNodes: nodes } as any);

  it('is true when the workload has an attached VPA profile', () => {
    const dep = { id: 'dep-1', type: 'Deployment', data: { vpas: [{ id: 'v1' }] } };
    expect(hasVpaTarget(dep as any, ctx([dep]))).toBe(true);
  });

  it('is true when a VPA node is connected to the workload', () => {
    const dep = { id: 'dep-1', type: 'Deployment', data: {} };
    const vpa = { id: 'vpa-1', type: 'VPA', data: {} };
    expect(hasVpaTarget(dep as any, ctx([dep, vpa], [{ source: 'vpa-1', target: 'dep-1' }]))).toBe(true);
  });

  it('is false without a VPA or for a bare Pod', () => {
    const dep = { id: 'dep-1', type: 'Deployment', data: {} };
    expect(hasVpaTarget(dep as any, ctx([dep]))).toBe(false);

    const pod = { id: 'pod-1', type: 'Pod', data: { vpas: [{ id: 'v1' }] } };
    expect(hasVpaTarget(pod as any, ctx([pod]))).toBe(false);
  });
});
