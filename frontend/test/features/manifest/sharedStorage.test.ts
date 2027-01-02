import { describe, it, expect } from 'vitest';
import { applyVolumeConfig } from '@/features/manifest/sharedStorage';

describe('sharedStorage', () => {
  it('uses fallback PVC names when labels are missing or sanitize to empty', () => {
    const spec: { volumes?: unknown[] } = {};
    const container: { volumeMounts?: unknown[] } = {};
    const sourceEdgeMap = new Map([
      ['dep-1', [
        { source: 'dep-1', target: 'pvc-missing' },
        { source: 'dep-1', target: 'pvc-invalid' },
      ]],
    ]);
    const targetEdgeMap = new Map<string, any[]>();
    const nodeMap = new Map<string, any>([
      ['dep-1', { id: 'dep-1', type: 'Deployment' }],
      ['pvc-missing', { id: 'pvc-missing', type: 'PVC', data: {} }],
      ['pvc-invalid', { id: 'pvc-invalid', type: 'PVC', data: { label: '---' } }],
    ]);

    applyVolumeConfig(spec, container, ['dep-1'], targetEdgeMap, sourceEdgeMap, nodeMap);

    expect(spec.volumes).toEqual([
      { name: 'vol-data', persistentVolumeClaim: { claimName: 'data' } },
      { name: 'vol-pvc-invalid', persistentVolumeClaim: { claimName: 'pvc-invalid' } },
    ]);
    expect(container.volumeMounts).toEqual([
      { name: 'vol-data', mountPath: '/data-0' },
      { name: 'vol-pvc-invalid', mountPath: '/data-1' },
    ]);
  });
});
