import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { stripTrailingNumberSuffix } from '@/lib/utils';

const normalizeFilterTypes = (filterType?: string | string[]): string[] | null => {
  if (!filterType) return null;
  return Array.isArray(filterType) ? filterType : [filterType];
};

const toLowerCaseString = (value: unknown): string => {
  if (typeof value === 'string') return value.toLowerCase();
  if (typeof value === 'number') return String(value).toLowerCase();
  return '';
};

const matchesPodHash = (node: Node, normalized: string, podHash: string): boolean => {
  return node.type === 'Pod' && Boolean(podHash) && normalized.includes(`-${podHash}-`);
};

const matchesStackedStatefulSetPod = (node: Node, normalized: string, label: string): boolean => {
  if (node.type !== 'Pod') return false;
  const data = node.data as any;
  const isStatefulSet = data?.workloadType === 'StatefulSet' || data?.type === 'StatefulSet';
  const replicas = Number(data?.replicas);
  if (!isStatefulSet || !Number.isFinite(replicas) || replicas <= 1) return false;

  const baseName = String(data?.baseName || stripTrailingNumberSuffix(label)).toLowerCase();
  const parsedStart = Number.parseInt(String(data?.replicaSuffix ?? '0'), 10);
  const start = Number.isFinite(parsedStart) ? parsedStart : 0;
  for (let offset = 0; offset < replicas; offset++) {
    if (normalized === `${baseName}-${start + offset}`) return true;
  }
  return false;
};

/**
 * Finds a canvas node matching either by ID, label, or pod group hash case-insensitively.
 * Supports finding stacked pod cards when targeted by specific replica pod names containing `podHash`.
 *
 * @param nodes - Array of React Flow canvas nodes.
 * @param targetName - Target node ID, label, or full pod name to locate.
 * @param filterType - Optional resource type string or array of allowed node types.
 * @returns Matching Node instance or undefined if not found.
 */
export const findNodeByTargetName = (
  nodes: Node[],
  targetName: string,
  filterType?: string | string[]
): Node<K8sNodeData> | undefined => {
  const normalized = targetName.toLowerCase();
  const types = normalizeFilterTypes(filterType);

  return nodes.find((node) => {
    if (types && !types.includes(node.type)) return false;
    const label = toLowerCaseString(node.data?.label);
    const podHash = toLowerCaseString(node.data?.podHash);
    if (node.id.toLowerCase() === normalized || label === normalized) return true;
    if (matchesPodHash(node, normalized, podHash)) return true;
    return matchesStackedStatefulSetPod(node, normalized, label);
  }) as Node<K8sNodeData> | undefined;
};

/**
 * Extracts attached child resources (e.g., secrets, configMaps, roles, HPAs) from canvas nodes.
 *
 * @template T - Type of the attached resource item.
 * @param nodes - Array of canvas nodes to scan.
 * @param key - Property key under node data storing attached items array.
 * @returns Array of objects containing the resource item and its owner node's label.
 */
export const extractAttachedResources = <T>(
  nodes: Node[],
  key: string
): { item: T; ownerLabel: string }[] => {
  const result: { item: T; ownerLabel: string }[] = [];
  nodes.forEach((n) => {
    const list = n.data?.[key];
    if (Array.isArray(list)) {
      list.forEach((item: T) => {
        result.push({ item, ownerLabel: (n.data?.label as string) || n.id });
      });
    }
  });
  return result;
};

/**
 * Computes standard Kubernetes pod ready status string and human-readable status text.
 *
 * @param rawStatus - Raw pod status string from node data.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @returns Object containing ready container ratio (e.g. '1/1') and display status.
 */
export const getPodDisplayStatus = (
  rawStatus: string | undefined,
  isSimulating: boolean
): { ready: string; displayStatus: string } => {
  const status = rawStatus || (isSimulating ? 'Running' : 'Pending');
  const ready = status === 'ready' || status === 'Running' ? '1/1' : '0/1';
  let displayStatus = status;
  if (status === 'ready') displayStatus = 'Running';
  if (status === 'pending') displayStatus = 'Pending';
  return { ready, displayStatus };
};
