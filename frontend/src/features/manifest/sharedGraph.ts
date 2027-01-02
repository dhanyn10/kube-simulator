/**
 * Graph lookups and resource blocks shared by workload manifest builders.
 */

import { parseCPU, parseMemory } from '@/lib/utils';
import { getConnectedResourceLimitItem, getNodeResourceLimitItem } from '@/domain/k8s/resourceLimitItems';
import { sanitizeName } from './sharedPrimitives';

/** Builds source- and target-indexed edge maps for fast graph lookups. */
export const buildEdgeMaps = (edges: any[]) => {
  const sourceEdgeMap = new Map<string, any[]>();
  const targetEdgeMap = new Map<string, any[]>();

  edges.forEach((edge) => {
    if (!sourceEdgeMap.has(edge.source)) sourceEdgeMap.set(edge.source, []);
    sourceEdgeMap.get(edge.source)!.push(edge);

    if (!targetEdgeMap.has(edge.target)) targetEdgeMap.set(edge.target, []);
    targetEdgeMap.get(edge.target)!.push(edge);
  });

  return { sourceEdgeMap, targetEdgeMap };
};

/**
 * Resolves the namespace name from explicit `data.namespace` or by walking the
 * parent chain (both `parentId` and `data.parentId`), matching
 * `resolveNodeNamespace` in the UI. Returns '' when no namespace is set.
 */
export const getNamespace = (node: any, nodeMap: Map<string, any>): string => {
  if (!node) return '';
  const explicitNamespace = node.data?.namespace;
  if (typeof explicitNamespace === 'string' && explicitNamespace.trim()) {
    return sanitizeName(explicitNamespace.trim());
  }

  let current: any = node;
  const seen = new Set<string>();
  let parentId = current.parentId || current.data?.parentId;
  while (parentId && !seen.has(String(parentId))) {
    const id = String(parentId);
    seen.add(id);
    const parent = nodeMap.get(id);
    if (!parent) return '';
    if (parent.type === 'Namespace') {
      return sanitizeName(parent.data?.label || parent.data?.name || parent.id || '');
    }
    current = parent;
    parentId = current.parentId || current.data?.parentId;
  }
  return '';
};

/** Builds a Kubernetes resources block from CPU and memory request/limit fields. */
const createResourceObject = (data: any) => {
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
