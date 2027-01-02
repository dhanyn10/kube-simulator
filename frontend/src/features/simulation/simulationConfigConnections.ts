import type { Node } from '@xyflow/react';
import type { K8sConfigMapItem, K8sNodeData, K8sSecretItem } from '@/types';
import { getSecretNodeItems } from '@/lib/secretNodeData';
import type { SimulationContext } from './simulationTypes';

const getWorkloadNodeIds = (dep: Node, ctx: SimulationContext): string[] => {
  const ids = [String(dep.id)];
  if (dep.type !== 'Pod') {
    for (const child of ctx.childPodMap?.get(String(dep.id)) || []) {
      ids.push(String(child.id));
    }
  }
  return ids;
};

const findNode = (id: string, ctx: SimulationContext): Node | undefined =>
  ctx.nodeMap?.get(id) ?? ctx.nodes.find((node) => String(node.id) === id);

const getConnectedNodesByType = (
  dep: Node,
  ctx: SimulationContext,
  type: 'ConfigMap' | 'Secret'
): Node[] => {
  const result: Node[] = [];
  const seen = new Set<string>();
  for (const workloadId of getWorkloadNodeIds(dep, ctx)) {
    const neighborIds = [
      ...(ctx.edgeMap?.get(workloadId) || []).map((edge) => String(edge.target)),
      ...(ctx.targetEdgeMap?.get(workloadId) || []).map((edge) => String(edge.source)),
    ];
    for (const neighborId of neighborIds) {
      if (seen.has(neighborId)) continue;
      seen.add(neighborId);
      const node = findNode(neighborId, ctx);
      if (node?.type === type) result.push(node);
    }
  }
  return result;
};

const createConfigMapItem = (node: Node): K8sConfigMapItem => ({
  id: String(node.id),
  name: String(node.data?.label || node.id),
  configData: Array.isArray(node.data?.configData) ? node.data.configData : [],
});

const createSecretItem = (node: Node): K8sSecretItem => ({
  id: String(node.id),
  name: String(node.data?.label || node.id),
  type: typeof node.data?.type === 'string' ? node.data.type : 'Opaque',
  secretData: getSecretNodeItems(node.data as Partial<K8sNodeData>),
});

const appendUniqueItems = <T extends { id: string; name: string }>(
  attached: readonly T[],
  connected: readonly T[]
): T[] => {
  const result: T[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const item of [...attached, ...connected]) {
    if (!item) continue;
    if ((item.id && seenIds.has(item.id)) || (item.name && seenNames.has(item.name))) continue;
    if (item.id) seenIds.add(item.id);
    if (item.name) seenNames.add(item.name);
    result.push(item);
  }
  return result;
};

/** Attached ConfigMaps plus standalone ConfigMap nodes connected in either direction. */
export const getWorkloadConfigMapItems = (dep: Node, ctx: SimulationContext): K8sConfigMapItem[] => {
  const data = dep.data as K8sNodeData;
  const attached = Array.isArray(data?.configMaps) ? data.configMaps : [];
  const connected = getConnectedNodesByType(dep, ctx, 'ConfigMap').map(createConfigMapItem);
  return appendUniqueItems(attached, connected);
};

/** Attached Secrets plus standalone Secret nodes connected in either direction. */
export const getWorkloadSecretItems = (dep: Node, ctx: SimulationContext): K8sSecretItem[] => {
  const data = dep.data as K8sNodeData;
  const attached = Array.isArray(data?.secrets) ? data.secrets : [];
  const connected = getConnectedNodesByType(dep, ctx, 'Secret').map(createSecretItem);
  return appendUniqueItems(attached, connected);
};
