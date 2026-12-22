/**
 * Pure attachment helpers and modal actions for ConfigMapModal.
 */

import type { K8sConfigMapItem } from '@/types';
import type { ComponentOption } from '@/features/ui/formTypes';
import { getPodReplicaGroupInfo } from '@/features/workload/podReplicaGroupHelpers';
import type { PodReplicaGroupInfo } from '@/features/workload/podReplicaGroupHelpers';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { removeConfigMapFromLocal } from '@/storage/configMapStorage';

export type ConfigMapModalMode = 'form' | 'list' | 'profile';

export interface ConfigMapModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialConfigMap?: K8sConfigMapItem | null;
  readonly initialViewMode?: 'form' | 'list';
  readonly onSave: (configMapItem: K8sConfigMapItem) => void;
}

function isNodeConfigMapAttached(
  node: any,
  cmId: string | undefined,
  cmName: string | undefined,
  resourceNames: readonly string[],
  groupInfo: PodReplicaGroupInfo
): boolean {
  const nodeLabel = (node.data?.label as string) || node.id;
  const hasConfigMapsArray = Array.isArray(node.data?.configMaps);

  if (hasConfigMapsArray) {
    return node.data.configMaps.some(
      (c: any) => (cmId && c.id === cmId) || (cmName && c.name === cmName)
    );
  }

  return resourceNames.some(
    (r) =>
      r === nodeLabel ||
      r === node.id ||
      (groupInfo.isGroup && (r === groupInfo.groupLabel || nodeLabel.startsWith(`${r}-`)))
  );
}

/**
 * Finds all canvas nodes/groups attached to a ConfigMap (by `cmId` or `cmName`),
 * using replica-group info and optional comma-separated resource name filter.
 *
 * @param cmId - ConfigMap id (may be undefined).
 * @param cmName - ConfigMap name.
 * @param nodes - Canvas nodes.
 * @param resourceName - Optional comma-separated target resource name filter.
 * @returns Array of `ComponentOption` ({ id, label, type }) of attached components.
 */
export function findAllAttachedComponents(
  cmId: string | undefined,
  cmName: string | undefined,
  nodes: any[],
  resourceName?: string
): ComponentOption[] {
  if (!cmId && !cmName) return [];

  const results: ComponentOption[] = [];
  const foundKeys = new Set<string>();
  const resourceNames = resourceName
    ? resourceName.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  nodes.forEach((node) => {
    const groupInfo = getPodReplicaGroupInfo(node);
    if (foundKeys.has(groupInfo.groupKey)) return;

    if (isNodeConfigMapAttached(node, cmId, cmName, resourceNames, groupInfo)) {
      foundKeys.add(groupInfo.groupKey);
      results.push({
        id: groupInfo.groupKey,
        label: groupInfo.groupLabel,
        type: node.type || 'Node',
      });
    }
  });

  return results;
}

/**
 * Syncs the configmap attachment list (`updateNodeData`) on all nodes: adds the new
 * configmap when the node is in `attachedIds` (or its replica group is), replaces when
 * already attached, or removes when detached but still listed.
 *
 * @param nodes - Canvas nodes.
 * @param targetId - Target node id (renamed cases).
 * @param cmName - New configmap name.
 * @param oldCmName - Previous configmap name (for rename).
 * @param configMapItem - The configmap item to sync.
 * @param attachedIds - Set of attached node/group ids.
 * @param updateNodeData - Callback to update node data.
 */
export function syncNodesConfigMap(
  nodes: any[],
  targetId: string | undefined,
  cmName: string,
  oldCmName: string | undefined,
  configMapItem: K8sConfigMapItem,
  attachedIds: Set<string>,
  updateNodeData: (id: string, data: any) => void
) {
  nodes.forEach((node) => {
    const currentList: K8sConfigMapItem[] = node.data?.configMaps || [];
    const isThisCm = (c: K8sConfigMapItem) =>
      Boolean((targetId && c.id === targetId) || (cmName && c.name === cmName) || (oldCmName && c.name === oldCmName));
    const hasThisCm = currentList.some(isThisCm);

    const groupInfo = getPodReplicaGroupInfo(node);
    const isAttached = attachedIds.has(node.id) || (groupInfo.isGroup && attachedIds.has(groupInfo.groupKey));

    if (isAttached) {
      const nextList = hasThisCm
        ? currentList.map((c) => (isThisCm(c) ? configMapItem : c))
        : [...currentList, configMapItem];
      updateNodeData(node.id, { configMaps: nextList });
    } else if (hasThisCm) {
      updateNodeData(node.id, {
        configMaps: currentList.filter((c) => !isThisCm(c)),
      });
    }
  });
}

/**
 * Merges currently attached components with those found in `nodes` that are attached
 * to `sourceCm`, avoiding duplicates by component key.
 *
 * @param currentAttached - Existing `ComponentOption[]`.
 * @param sourceCm - Source configmap item.
 * @param nodes - Canvas nodes.
 * @returns Merged component options array.
 */
export function mergeAttachedComponents(
  currentAttached: readonly ComponentOption[],
  sourceCm: K8sConfigMapItem,
  nodes: any[]
): ComponentOption[] {
  const existingAttached = findAllAttachedComponents(
    sourceCm.id,
    sourceCm.name,
    nodes,
    sourceCm.resourceName
  );
  const combined = [...currentAttached];
  existingAttached.forEach((comp) => {
    if (!combined.some((c) => c.id === comp.id)) {
      combined.push(comp);
    }
  });

  return combined;
}


export function getModalTitle(
  mode: ConfigMapModalMode,
  hasExistingItem: boolean,
  selectedProfile: string
): string {
  if (mode === 'list') {
    return 'Cluster ConfigMaps Overview';
  }
  if (mode === 'profile') {
    return `ConfigMap Profile — ${selectedProfile}`;
  }
  if (hasExistingItem) {
    return 'Edit ConfigMap';
  }
  return 'Attach ConfigMap';
}

export function getModalSubtitle(
  mode: ConfigMapModalMode,
  filteredCount: number,
  targetNodeLabel: string | undefined,
  selectedProfile: string
): string {
  if (mode === 'list') {
    const plural = filteredCount === 1 ? '' : 's';
    return `${filteredCount} ConfigMap${plural} available across cluster`;
  }
  if (mode === 'profile') {
    return `Canvas Profile: ${selectedProfile} • Evaluation Precedence Order`;
  }
  if (targetNodeLabel) {
    return `Target card: ${targetNodeLabel}`;
  }
  return 'Configure Key-Value Data';
}

export function removeConfigMapFromNodeOrStore(
  item: OverviewItem,
  nodes: any[],
  updateNodeData: (id: string, data: any) => void,
  deleteSavedConfigMap: (id: string) => void,
  addLog: (level: 'info' | 'warn' | 'error', message: string, category?: string) => void
): void {
  if (item.ownerNode.id !== 'cluster-storage') {
    const owner = nodes.find((n) => n.id === item.ownerNode.id);
    if (owner) {
      const currentList: any[] = owner.data?.configMaps || [];
      const updatedList = currentList.filter((x) => x.id !== item.rawItem.id);
      updateNodeData(item.ownerNode.id, { configMaps: updatedList });
      addLog(
        'info',
        `[Attached Resource] Removed ConfigMap '${item.name}' from ${item.ownerNode.label}`,
        'UI'
      );
    }
  }
  void removeConfigMapFromLocal(item.rawItem.id);
  deleteSavedConfigMap(item.rawItem.id);
}
