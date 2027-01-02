import { describe, it, expect } from 'vitest';
import { Edge, Node } from '@xyflow/react';
import {
  HPA_DEFAULT_MAX_REPLICAS,
  HPA_DEFAULT_MIN_REPLICAS,
  HPA_DEFAULT_TARGET_CPU,
  normalizeHpaConfig,
  resolveHpaReplicaBounds,
  resolvePrimaryHpaTarget,
  resolveWorkloadHpaConfigs,
} from '@/domain/k8s/hpaConfig';

const node = (id: string, type: string, data: Record<string, any> = {}): Node =>
  ({ id, type, data, position: { x: 0, y: 0 } }) as Node;

const edge = (source: string, target: string): Edge =>
  ({ id: `${source}-${target}`, source, target }) as Edge;

describe('hpaConfig defaults', () => {
  it('exposes one shared set of creation defaults', () => {
    expect(HPA_DEFAULT_MIN_REPLICAS).toBe(1);
    expect(HPA_DEFAULT_MAX_REPLICAS).toBe(10);
    expect(HPA_DEFAULT_TARGET_CPU).toBe(50);
  });

  it('normalizes missing and invalid values without losing CPU-only semantics', () => {
    const config = normalizeHpaConfig({ minReplicas: 0, maxReplicas: 0, targetMemory: 0 }, 'node');
    expect(config.minReplicas).toBe(1);
    expect(config.maxReplicas).toBe(10);
    expect(config.targetCPU).toBe(50);
    expect(config.targetMemory).toBeUndefined();
  });

  it('keeps max replicas above min replicas', () => {
    expect(resolveHpaReplicaBounds({ minReplicas: 8, maxReplicas: 2 })).toEqual({
      minReplicas: 8,
      maxReplicas: 8,
    });
  });
});

describe('resolveWorkloadHpaConfigs', () => {
  it('merges attached HPA profiles with the lower profile winning and prefers them over a connected HPA node', () => {
    const workload = node('dep-1', 'Deployment', {
      hpas: [
        { id: 'hpa-1', name: 'cpu-hpa', targetCPU: 60, minReplicas: 2, maxReplicas: 8, targetMemory: 55 },
        { id: 'hpa-2', name: 'full-hpa', targetCPU: 70, maxReplicas: 12, targetMemory: 80 },
      ],
    });
    const connected = node('hpa-node', 'HPA', { targetCPU: 90 });
    const nodes = [workload, connected];

    const resolved = resolveWorkloadHpaConfigs(workload, nodes, [edge('hpa-node', 'dep-1')]);

    expect(resolved.connectedHpa).toBeUndefined();
    expect(resolved.configs).toHaveLength(1);
    expect(resolved.configs[0]).toMatchObject({
      hpaName: 'full-hpa',
      minReplicas: 2,
      maxReplicas: 12,
      targetCPU: 70,
      targetMemory: 80,
      source: 'attached',
    });
  });

  it('falls back to the connected HPA node when nothing is attached', () => {
    const workload = node('dep-1', 'Deployment');
    const connected = node('hpa-node', 'HPA', { targetCPU: 65, minReplicas: 2, maxReplicas: 4 });
    const nodes = [workload, connected];

    const resolved = resolveWorkloadHpaConfigs(workload, nodes, [edge('hpa-node', 'dep-1')]);

    expect(resolved.connectedHpa?.id).toBe('hpa-node');
    expect(resolved.configs).toHaveLength(1);
    expect(resolved.configs[0]).toMatchObject({
      source: 'connected',
      targetCPU: 65,
      minReplicas: 2,
      maxReplicas: 4,
    });
  });

  it('falls back to legacy replica fields stored on the workload', () => {
    const workload = node('dep-1', 'Deployment', { minReplicas: 2, maxReplicas: 6, targetCPU: 55 });

    const resolved = resolveWorkloadHpaConfigs(workload, [workload], []);

    expect(resolved.configs).toHaveLength(1);
    expect(resolved.configs[0]).toMatchObject({ source: 'node', targetCPU: 55 });
  });

  it('returns no configs when the workload has no autoscaler', () => {
    const workload = node('dep-1', 'Deployment');
    expect(resolveWorkloadHpaConfigs(workload, [workload], []).configs).toEqual([]);
  });
});

describe('resolvePrimaryHpaTarget', () => {
  it('uses the workload resolver before an unrelated HPA node', () => {
    const workload = node('dep-1', 'Deployment', { hpas: [{ targetCPU: 70 }] });
    const unrelatedHpa = node('hpa-1', 'HPA', { targetCPU: 90 });

    expect(resolvePrimaryHpaTarget([workload, unrelatedHpa], [])).toEqual({
      hasHpa: true,
      targetCPU: 70,
    });
  });

  it('resolves a connected HPA node through the shared workload priority', () => {
    const workload = node('dep-1', 'Deployment');
    const connected = node('hpa-1', 'HPA', { targetCPU: 65 });

    expect(resolvePrimaryHpaTarget([workload, connected], [edge('hpa-1', 'dep-1')])).toEqual({
      hasHpa: true,
      targetCPU: 65,
    });
  });

  it('still reports a disconnected HPA node', () => {
    const disconnected = node('hpa-1', 'HPA', { targetCPU: 85 });
    expect(resolvePrimaryHpaTarget([disconnected], [])).toEqual({ hasHpa: true, targetCPU: 85 });
  });

  it('returns the shared default when no HPA exists', () => {
    expect(resolvePrimaryHpaTarget([node('dep-1', 'Deployment')], [])).toEqual({
      hasHpa: false,
      targetCPU: 50,
    });
  });
});
