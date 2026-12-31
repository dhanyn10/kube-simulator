import { describe, it, expect } from 'vitest';
import { resolveServiceTargetPort } from '@/features/manifest/serviceTargetHelpers';

describe('serviceTargetHelpers edge branches', () => {
  it('skips incoming-edge lookup when targetEdgeMap is omitted', () => {
    const serviceNode = {
      id: 'svc-1',
      type: 'Service',
      data: { label: 'api' },
    };
    const nodeMap = new Map<string, any>([[serviceNode.id, serviceNode]]);

    expect(
      resolveServiceTargetPort(serviceNode, 80, nodeMap, new Map(), undefined)
    ).toBeUndefined();
  });

  it('ignores child pod ports that are not numeric', () => {
    const workload = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'api' },
    };
    const invalidPortPod = {
      id: 'pod-1',
      type: 'Pod',
      parentId: workload.id,
      data: { port: 'not-a-number' },
    };
    const serviceNode = {
      id: 'svc-1',
      type: 'Service',
      data: { label: 'api-svc' },
    };
    const nodeMap = new Map<string, any>([
      [serviceNode.id, serviceNode],
      [workload.id, workload],
      [invalidPortPod.id, invalidPortPod],
    ]);
    const sourceEdgeMap = new Map<string, any[]>([
      [serviceNode.id, [{ id: 'e1', source: serviceNode.id, target: workload.id }]],
    ]);

    expect(
      resolveServiceTargetPort(serviceNode, 80, nodeMap, sourceEdgeMap, new Map())
    ).toBeUndefined();
  });
});
