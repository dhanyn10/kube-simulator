import { describe, expect, it } from 'vitest';
import {
  getHpaOverrides,
  getVpaOverrides,
  resolveEffectiveHpaItem,
  resolveEffectiveVpaItem,
} from '@/domain/k8s/autoscalingOverrides';
import type { K8sHpaItem, K8sVpaItem } from '@/types';

describe('autoscaling layered profiles', () => {
  it('merges HPA parameters with lower profiles overriding matching fields', () => {
    const hpas: K8sHpaItem[] = [
      { id: 'h1', name: 'top', minReplicas: 2, maxReplicas: 8, targetCPU: 80, targetMemory: 70 },
      { id: 'h2', name: 'bottom', minReplicas: 1, maxReplicas: 12, targetCPU: 60 },
    ];

    expect(resolveEffectiveHpaItem(hpas)).toMatchObject({
      id: 'h2',
      name: 'bottom',
      minReplicas: 1,
      maxReplicas: 12,
      targetCPU: 60,
      targetMemory: 70,
    });
  });

  it('ignores empty entries and reports overridden fields by the lower profile name', () => {
    const hpas = [
      null,
      { id: 'h1', name: 'top', minReplicas: 2, maxReplicas: 8, targetCPU: 80, targetMemory: 70 },
      { id: 'h2', name: 'bottom', minReplicas: 1, maxReplicas: 12, targetCPU: 60 },
    ] as Array<K8sHpaItem | null>;

    const overrides = getHpaOverrides(hpas);
    expect(overrides).toHaveLength(2);
    expect(overrides[0]).toEqual({
      minReplicas: { overridden: true, overriddenBy: 'bottom' },
      maxReplicas: { overridden: true, overriddenBy: 'bottom' },
      targetCPU: { overridden: true, overriddenBy: 'bottom' },
    });
    expect(overrides[1]).toEqual({});
  });

  it('merges VPA profiles with the lower update mode winning and marks upper as overridden', () => {
    const vpas: K8sVpaItem[] = [
      { id: 'v1', name: 'top-vpa', updateMode: 'Off' },
      { id: 'v2', name: 'bottom-vpa', updateMode: 'Auto' },
    ];

    expect(resolveEffectiveVpaItem(vpas)).toMatchObject({
      id: 'v2',
      name: 'bottom-vpa',
      updateMode: 'Auto',
    });
    expect(getVpaOverrides(vpas)).toEqual([
      { updateMode: { overridden: true, overriddenBy: 'bottom-vpa' } },
      {},
    ]);
  });
});
