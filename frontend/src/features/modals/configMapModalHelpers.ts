import { K8sConfigMapItem } from '@/types';
import { sanitizeSlug } from '@/lib/utils';
import type { ComponentOption, KeyValueItem } from '@/features/ui/formTypes';
import { extractPodBaseName } from '@/features/nodes/baseNodeHelpers';
import { OverviewItem } from './attachedResourceOverviewHelpers';
import rawPredefinedKeys from './configMapPredefinedKeys.json';

export type ConfigRow = KeyValueItem;

export interface ValueSuggestionItem {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

export interface KeySuggestion {
  readonly key: string;
  readonly label: string;
  readonly valueSuggestions: readonly ValueSuggestionItem[];
  readonly hint: string;
}

export const PREDEFINED_KEYS: readonly KeySuggestion[] = rawPredefinedKeys;

const matchesQuery = (text: string, q: string): boolean => text.toLowerCase().includes(q);

/**
 * Finds predefined key info for a given key name.
 */
export const findActiveKeyInfo = (keyName: string): KeySuggestion | undefined => {
  const normalizedKey = keyName.trim().toUpperCase();
  return PREDEFINED_KEYS.find((pk) => pk.key === normalizedKey);
};

/**
 * Filters predefined keys matching a user search key string.
 */
export const filterKeysByQuery = (keyQuery: string): KeySuggestion[] => {
  const normalizedQuery = keyQuery.toLowerCase();
  return PREDEFINED_KEYS.filter((presetKey) => matchesQuery(presetKey.key, normalizedQuery));
};

/**
 * Filters value suggestions for a specific key info matching a user search value string.
 */
export const filterValuesByQuery = (
  keyInfo: KeySuggestion | undefined,
  valueQuery: string
): readonly ValueSuggestionItem[] => {
  if (!keyInfo) return [];
  const normalizedQuery = valueQuery.toLowerCase();
  return keyInfo.valueSuggestions.filter(
    (option) => matchesQuery(option.value, normalizedQuery) || matchesQuery(option.description, normalizedQuery)
  );
};

/**
 * Constructs a standardized K8sConfigMapItem object.
 */
export const buildConfigMapItem = (
  initialId: string | undefined,
  rawName: string,
  configData: Array<{ key: string; value: string }>
): K8sConfigMapItem => {
  const suffix = crypto.randomUUID().split('-')[0];
  const id = initialId || `cm-${Date.now()}-${suffix}`;
  const trimmedName = rawName?.trim();
  const name = trimmedName ? sanitizeSlug(trimmedName) : id;
  return {
    id,
    name: name || id,
    configData,
  };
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
    (c) => c.id === targetOptionId || (groupInfo?.isGroup && c.label === groupInfo.groupLabel)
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

/**
 * Collects the raw underlying resource items from an overview list, removing the
 * currently edited item and de-duplicating entries that share the same name.
 *
 * @param items - Overview rows whose `rawItem` payloads should be extracted.
 * @param currentId - Id of the item being edited which must be excluded, if any.
 * @returns Unique raw items, in first-seen order, excluding the current one.
 */
export function extractUniqueRawItems<T extends { id: string; name: string }>(
  items: readonly OverviewItem[],
  currentId?: string | null
): T[] {
  const list: T[] = [];
  const seen = new Set<string>();
  items.forEach((item) => {
    const raw = item.rawItem as T;
    if (raw && raw.id !== currentId && !seen.has(raw.name)) {
      seen.add(raw.name);
      list.push(raw);
    }
  });
  return list;
}
