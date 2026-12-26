import type { K8sNodeData } from '@/types';
import type { ComponentOption } from '@/types/formTypes';

/**
 * Extracts base application name for Pod resource cards.
 *
 * @param data - Kubernetes node data object.
 * @returns Clean base name string for editing and display.
 */
export const extractPodBaseName = (data: K8sNodeData): string => {
  if (data.type && data.type !== 'Pod') return data.baseName || data.label || 'pod';
  if (data.baseName) return data.baseName;

  const hash = data.podHash;
  const suf = data.replicaSuffix;
  const label = data.label;

  if (hash && suf && label?.endsWith(`-${hash}-${suf}`)) {
    return label.slice(0, -(hash.length + suf.length + 2));
  }
  if (hash && label?.endsWith(`-${hash}`)) {
    return label.slice(0, -(hash.length + 1));
  }
  if (suf && label?.endsWith(`-${suf}`)) {
    return label.slice(0, -(suf.length + 1));
  }
  return data.label || 'pod';
};

export interface PodReplicaGroupInfo {
  readonly isGroup: boolean;
  readonly groupKey: string;
  readonly groupLabel: string;
}

/**
 * Extracts baseName and podHash from a standard Kubernetes replica pod label
 * formatted as `${baseName}-${podHash}-${replicaSuffix}` without regex backtracking.
 */
export function extractPodHashFromLabel(label?: string): { baseName?: string; podHash?: string } {
  if (!label?.includes('-')) return {};
  const segments = label.split('-');
  if (segments.length >= 3) {
    const suffix = segments.at(-1);
    const hash = segments.at(-2);
    if (hash?.length === 5 && suffix?.length === 5) {
      return {
        baseName: segments.slice(0, -2).join('-'),
        podHash: hash,
      };
    }
  }
  return {};
}

/**
 * Evaluates whether a canvas node belongs to a pod replica group and extracts
 * its unique deduplication group key and display label.
 */
export function getPodReplicaGroupInfo(node: any): PodReplicaGroupInfo {
  if (node?.type === 'Pod') {
    let podHash = node.data?.podHash;
    let baseName = node.data?.baseName;

    if (!podHash && typeof node.data?.label === 'string') {
      const extracted = extractPodHashFromLabel(node.data.label);
      if (extracted.podHash) {
        baseName = baseName || extracted.baseName;
        podHash = extracted.podHash;
      }
    }

    if (podHash) {
      const fallbackBase = node.data ? extractPodBaseName(node.data) : undefined;
      const resolvedBase = baseName || fallbackBase || 'pod';
      return {
        isGroup: true,
        groupKey: `pod-group:${resolvedBase}-${podHash}`,
        groupLabel: `${resolvedBase}-${podHash}`,
      };
    }
  }

  return {
    isGroup: false,
    groupKey: node?.id || '',
    groupLabel: (node?.data?.label as string) || node?.id || '',
  };
}

/**
 * Resolves the display label for the currently targeted canvas node, taking pod
 * replica groups into account before falling back to the node data label, the
 * supplied label, or the node id.
 *
 * @param groupInfo - Pod replica group info for the target, or `null` when unknown.
 * @param targetNode - Resolved target canvas node, if it exists.
 * @param targetNodeLabel - Optional pre-known label to use when no node object exists.
 * @param targetNodeId - Optional node id used as the last-resort label.
 * @returns The best available label for the target option (empty string if none).
 */
export function resolveTargetOptionLabel(
  groupInfo: PodReplicaGroupInfo | null,
  targetNode: any,
  targetNodeLabel?: string,
  targetNodeId?: string | null
): string {
  if (groupInfo?.isGroup) {
    return groupInfo.groupLabel;
  }
  if (targetNode) {
    return (targetNode.data?.label as string) || targetNode.id;
  }
  return targetNodeLabel || targetNodeId || '';
}

const ALLOWED_WORKLOADS = new Set(['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet', 'Service', 'Ingress']);

/**
 * Builds the list of selectable workload component options from the canvas nodes,
 * keeping only supported workload types and collapsing pod replicas into a single
 * option per replica group.
 *
 * @param nodes - All canvas nodes to scan for attachable workloads.
 * @returns Deduplicated component options with group-aware ids and labels.
 */
export function getAvailableWorkloadComponents(nodes: any[]): ComponentOption[] {
  const list: ComponentOption[] = [];
  const seenKeys = new Set<string>();

  nodes
    .filter((n) => ALLOWED_WORKLOADS.has(n.type || ''))
    .forEach((n) => {
      const groupInfo = getPodReplicaGroupInfo(n);
      if (!seenKeys.has(groupInfo.groupKey)) {
        seenKeys.add(groupInfo.groupKey);
        list.push({
          id: groupInfo.groupKey,
          label: groupInfo.groupLabel,
          type: n.type || 'Node',
        });
      }
    });

  return list;
}

/**
 * Ensures the target node appears in the component option list even when it would
 * not normally be offered (for example a node outside the allowed workload types).
 * Pod replica groups are matched by their group key so the target is not added twice.
 *
 * @param components - Existing component options to extend.
 * @param targetNodeId - Id of the target node, or `null` when there is no target.
 * @param targetNodeLabel - Optional label to use when the target node cannot be found.
 * @param nodes - All canvas nodes used to resolve the target node and its replica group.
 * @returns The original list, or a new list with the target option appended.
 */
export function appendTargetComponentOption(
  components: ComponentOption[],
  targetNodeId: string | null,
  targetNodeLabel: string | undefined,
  nodes: any[]
): ComponentOption[] {
  if (!targetNodeId || targetNodeId === 'cluster-storage') {
    return components;
  }
  const targetNode = nodes.find((n) => n.id === targetNodeId);
  const groupInfo = targetNode ? getPodReplicaGroupInfo(targetNode) : null;
  const targetOptionId = groupInfo?.isGroup ? groupInfo.groupKey : targetNodeId;
  const targetOptionLabel = resolveTargetOptionLabel(
    groupInfo,
    targetNode,
    targetNodeLabel,
    targetNodeId
  );
  const targetType = targetNode?.type || 'Node';

  const alreadyPresent = components.some(
    (component) => component.id === targetOptionId || (groupInfo?.isGroup && component.label === groupInfo.groupLabel)
  );

  if (!alreadyPresent) {
    return [
      ...components,
      {
        id: targetOptionId,
        label: targetOptionLabel,
        type: targetType,
      },
    ];
  }
  return components;
}
