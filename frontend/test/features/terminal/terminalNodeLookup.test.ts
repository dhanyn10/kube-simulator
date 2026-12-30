import { describe, it, expect } from 'vitest';
import type { Node } from '@xyflow/react';
import { findNodeByTargetName } from '@/features/terminal/log/nodeLookup';

const makeNode = (id: string, data: Record<string, unknown>, type = 'Pod'): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});

describe('terminal nodeLookup branch coverage', () => {
  it('matches a numeric node label by converting it to a lower-case string', () => {
    const numericLabelNode = makeNode('numeric-label', { label: 123 });

    expect(findNodeByTargetName([numericLabelNode], '123')).toEqual(numericLabelNode);
  });

  it('derives the StatefulSet base name from the label and defaults a missing replica suffix to zero', () => {
    const stackedPod = makeNode('sts-stacked', {
      label: 'redis-0',
      workloadType: 'StatefulSet',
      replicas: 2,
    });

    expect(findNodeByTargetName([stackedPod], 'redis-1')).toEqual(stackedPod);
  });

  it('falls back to replica start zero when the replica suffix is not numeric', () => {
    const stackedPod = makeNode('sts-invalid-suffix', {
      label: 'cache-0',
      baseName: 'cache',
      workloadType: 'StatefulSet',
      replicaSuffix: 'not-a-number',
      replicas: 2,
    });

    expect(findNodeByTargetName([stackedPod], 'cache-1')).toEqual(stackedPod);
  });
});
