/**
 * Graph lookups and resource blocks shared by workload manifest builders.
 */

import { parseCPU, parseMemory } from '@/lib/utils';
import { getConnectedResourceLimitItem, getNodeResourceLimitItem } from '@/features/workload/resourceLimitItems';
import { sanitizeName } from './sharedPrimitives';

/** Builds source- and target-indexed edge maps for fast graph lookups. */
export const buildEdgeMaps = (edges: any[]) => {
  const sourceEdgeMap = new Map<string, any[]>();
  const targetEdgeMap = new Map<string, any[]>();

  edges.forEach((e) => {
    if (!sourceEdgeMap.has(e.source)) sourceEdgeMap.set(e.source, []);
    sourceEdgeMap.get(e.source)!.push(e);

    if (!targetEdgeMap.has(e.target)) targetEdgeMap.set(e.target, []);
    targetEdgeMap.get(e.target)!.push(e);
  });

  return { sourceEdgeMap, targetEdgeMap };
};

/** Resolves the namespace name from a node's Namespace parent, if any. */
export const getNamespace = (node: any, nodeMap: Map<string, any>): string => {
  if (!node.parentId) return '';
  const parent = nodeMap.get(node.parentId);
  if (parent?.type === 'Namespace') {
    return sanitizeName(parent?.data?.label || '');
  }
  return '';
};

/** Checks whether any target workload has an attached or connected ResourceLimit node. */
export const hasConnectedResourceLimit = (
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): boolean => {
  return targetIDs.some((id) => {
    const targetEdges = targetEdgeMap.get(id) || [];
    if (targetEdges.some((e) => nodeMap.get(e.source)?.type === 'ResourceLimit')) {
      return true;
    }

    const sourceEdges = sourceEdgeMap.get(id) || [];
    return sourceEdges.some((e) => nodeMap.get(e.target)?.type === 'ResourceLimit');
  });
};

/** Builds a Kubernetes resources block from CPU and memory request/limit fields. */
export const createResourceObject = (data: any) => {
  let effectiveCpuReq = data.cpuRequest || data.cpuLimit;
  let effectiveMemReq = data.memoryRequest || data.memoryLimit;

  // QoS Admission Control integrity: requests must be <= limits
  if (data.cpuLimit && effectiveCpuReq && parseCPU(effectiveCpuReq) > parseCPU(data.cpuLimit)) {
    effectiveCpuReq = data.cpuLimit;
  }
  if (data.memoryLimit && effectiveMemReq && parseMemory(effectiveMemReq) > parseMemory(data.memoryLimit)) {
    effectiveMemReq = data.memoryLimit;
  }

  const requests: Record<string, string> = {};
  if (effectiveCpuReq) requests.cpu = effectiveCpuReq;
  if (effectiveMemReq) requests.memory = effectiveMemReq;

  const limits: Record<string, string> = {};
  if (data.cpuLimit) limits.cpu = data.cpuLimit;
  if (data.memoryLimit) limits.memory = data.memoryLimit;

  if (Object.keys(requests).length === 0 && Object.keys(limits).length === 0) {
    return undefined;
  }

  const res: any = { requests };
  if (Object.keys(limits).length > 0) res.limits = limits;
  return res;
};

/** Builds a resources block from the effective workload or connected-node limit values. */
export const getResourceConfig = (
  data: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
) => {
  if (data.yamlSettings?.resources === false) return undefined;

  const effective = getNodeResourceLimitItem(data, []) ??
    getConnectedResourceLimitItem(targetIDs, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (!effective) return undefined;

  return createResourceObject({
    ...data,
    cpuRequest: effective.cpuRequest ?? data.cpuRequest,
    cpuLimit: effective.cpuLimit ?? data.cpuLimit,
    memoryRequest: effective.memoryRequest ?? data.memoryRequest,
    memoryLimit: effective.memoryLimit ?? data.memoryLimit,
  });
};
