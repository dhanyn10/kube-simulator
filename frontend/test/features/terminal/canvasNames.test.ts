import { describe, it, expect } from 'vitest';
import { getPodNames } from '@/features/terminal/autocomplete/canvasNames';

describe('canvasNames', () => {
  it('uses the node id when a Pod has no data', () => {
    expect(getPodNames([{ id: 'bare-pod', type: 'Pod' } as any])).toEqual(['bare-pod']);
  });

  it('defaults StatefulSet pod ordinals when replicaSuffix is missing or non-numeric', () => {
    const nodes = [
      {
        id: 'sts-no-suffix',
        type: 'Pod',
        data: { label: 'redis', baseName: 'redis', workloadType: 'StatefulSet', replicas: 2 },
      },
      {
        id: 'sts-bad-suffix',
        type: 'Pod',
        data: {
          label: 'redis-abc',
          baseName: 'redis',
          workloadType: 'StatefulSet',
          replicas: 2,
          replicaSuffix: 'abc',
        },
      },
    ] as any[];

    expect(getPodNames(nodes)).toEqual(['redis-0', 'redis-1', 'redis-0', 'redis-1']);
  });

  it('resolves stacked pod names with explicit, empty, and missing pod hashes', () => {
    const nodes = [
      {
        id: 'stacked-explicit',
        type: 'Pod',
        data: {
          label: 'web-abc12-suf01',
          podHash: 'abc12',
          replicaSuffix: 'suf01',
          replicaSuffixes: ['suf01', 'suf02'],
        },
      },
      {
        id: 'stacked-empty-hash',
        type: 'Pod',
        data: {
          label: 'web-abc12-suf01',
          podHash: '',
          replicaSuffix: 'suf01',
          replicaSuffixes: ['suf01', 'suf02'],
        },
      },
      {
        id: 'stacked-missing-hash',
        type: 'Pod',
        data: {
          label: 'web-abc12-suf01',
          replicaSuffix: 'suf01',
          replicaSuffixes: ['suf01', 'suf02'],
        },
      },
    ] as any[];

    expect(getPodNames(nodes)).toEqual([
      'web-abc12-suf01',
      'web-abc12-suf02',
      'web-abc12-suf01',
      'web-abc12-suf02',
      'web-abc12-suf01',
      'web-abc12-suf02',
    ]);
  });
});
