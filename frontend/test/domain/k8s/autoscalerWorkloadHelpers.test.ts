import { describe, it, expect } from 'vitest';
import {
  SCALE_WORKLOAD_TYPES,
  findConnectedScaleWorkload,
  findConnectedScaleWorkloadFromArrays,
  hasScaleWorkloadNode,
  isScaleWorkloadType,
  isValidScaleWorkloadConnectionTarget,
} from '@/domain/k8s/autoscalerWorkloadHelpers';
import { getEdgeGraphIndex, getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };
const pod = { id: 'pod-1', type: 'Pod', data: { label: 'web-pod' } };
const statefulSet = { id: 'ss-1', type: 'StatefulSet', data: { label: 'db' } };

describe('autoscalerWorkloadHelpers', () => {
  it('exposes the scalable workload type set', () => {
    expect(SCALE_WORKLOAD_TYPES.has('Deployment')).toBe(true);
    expect(SCALE_WORKLOAD_TYPES.has('StatefulSet')).toBe(true);
    expect(SCALE_WORKLOAD_TYPES.has('ReplicaSet')).toBe(true);
    expect(SCALE_WORKLOAD_TYPES.has('Pod')).toBe(false);
    expect(isScaleWorkloadType(undefined)).toBe(false);
  });

  it('detects whether the graph contains any scalable workload', () => {
    expect(hasScaleWorkloadNode(getNodeGraphIndex([pod]))).toBe(false);
    expect(hasScaleWorkloadNode(getNodeGraphIndex([deployment]))).toBe(true);
    expect(hasScaleWorkloadNode(getNodeGraphIndex([statefulSet]))).toBe(true);
  });

  it('resolves connected workloads in both edge directions', () => {
    const forwardNodes = getNodeGraphIndex([deployment]);
    const forwardEdges = getEdgeGraphIndex([{ id: 'e1', source: 'hpa-1', target: 'dep-1' }]);
    expect(findConnectedScaleWorkload(forwardNodes, forwardEdges, 'hpa-1')?.id).toBe('dep-1');

    const reverseNodes = getNodeGraphIndex([deployment]);
    const reverseEdges = getEdgeGraphIndex([{ id: 'e2', source: 'dep-1', target: 'hpa-1' }]);
    expect(findConnectedScaleWorkload(reverseNodes, reverseEdges, 'hpa-1')?.id).toBe('dep-1');
  });

  it('ignores non-scalable connected nodes', () => {
    const nodes = getNodeGraphIndex([pod]);
    const edges = getEdgeGraphIndex([{ id: 'e1', source: 'hpa-1', target: 'pod-1' }]);
    expect(findConnectedScaleWorkload(nodes, edges, 'hpa-1')).toBeUndefined();
    expect(findConnectedScaleWorkload(getNodeGraphIndex([]), getEdgeGraphIndex([]), 'hpa-1')).toBeUndefined();
  });

  it('supports the array-based lookup for config components', () => {
    const edges = [{ source: 'ss-1', target: 'vpa-1' }];
    expect(findConnectedScaleWorkloadFromArrays([statefulSet], edges, 'vpa-1')?.id).toBe('ss-1');
    expect(findConnectedScaleWorkloadFromArrays([pod], [{ source: 'vpa-1', target: 'pod-1' }], 'vpa-1')).toBeUndefined();
    expect(findConnectedScaleWorkloadFromArrays([statefulSet], [], 'vpa-1')).toBeUndefined();
  });

  it('validates connection targets sharing the scalable type set', () => {
    const nodes = [deployment, pod];
    expect(isValidScaleWorkloadConnectionTarget(nodes, 'dep-1')).toBe(true);
    expect(isValidScaleWorkloadConnectionTarget(nodes, 'pod-1')).toBe(false);
    expect(isValidScaleWorkloadConnectionTarget(nodes, 'missing')).toBe(false);
    expect(isValidScaleWorkloadConnectionTarget(nodes, null)).toBe(false);
  });
});
