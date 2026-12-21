/** Shared actions for the reusable resource limit item library. */

import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { Node } from '@xyflow/react';
import { K8sNodeData, K8sResourceLimitItem, ResourceLimitOverrides } from '@/types';
import {
  clearResourceLimitPatch,
  countResourceLimitUsage,
  getResourceLimitPatch,
  mergeEmbeddedResourceLimitItems,
  normalizeResourceLimitItem,
  resolveResourceLimitItem,
} from '@/features/workload/resourceLimitItems';
import {
  persistResourceLimitItem,
  removeResourceLimitFromLocal,
  saveResourceLimitsToLocal,
} from '@/storage/resourceLimitStorage';

/** Generates a collision-safe library item ID. */
export const createResourceLimitItemId = (): string => {
  const cryptoApi = globalThis.crypto;
  return cryptoApi?.randomUUID?.() ?? `res-limit-${cryptoApi?.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()}`;
};

/** Saves an item to the library and optionally makes it the active limit of one node. */
export const saveResourceLimitItem = (item: K8sResourceLimitItem, nodeId?: string): void => {
  const store = useFlowStore.getState();
  const targetNode = nodeId ? store.nodes.find((candidate) => candidate.id === nodeId) : undefined;
  const saved = normalizeResourceLimitItem({
    ...item,
    id: item.id || createResourceLimitItemId(),
    profileName: item.profileName || getActiveProfileName(store.currentProject),
    resourceName: targetNode
      ? String(targetNode.data?.label || nodeId)
      : item.resourceName,
    resourceType: targetNode ? targetNode.type : item.resourceType,
  });

  store.addOrUpdateSavedResourceLimit(saved);
  void persistResourceLimitItem(saved);

  if (nodeId) {
    const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === nodeId);
    if (node) {
      const data = node.data as K8sNodeData;
      const attachedItem = normalizeResourceLimitItem({
        ...saved,
        profileName: getActiveProfileName(useFlowStore.getState().currentProject),
        resourceName: String(node.data?.label || nodeId),
        resourceType: node.type,
      });
      useFlowStore.getState().updateNodeData(nodeId, {
        ...getResourceLimitPatch(data, attachedItem, {}),
        resourceLimitOverrides: undefined,
      });
    }
    store.addLog('info', `[Resource Limit Saved] Saved and attached "${saved.name}"`, 'UI');
  } else {
    store.addLog('info', `[Resource Limit Saved] Saved library item "${saved.name}"`, 'UI');
  }
};

/** Releases a node from an item. The shared library item is intentionally kept. */
export const detachResourceLimitItem = (nodeId: string, itemId: string, itemName: string): void => {
  const store = useFlowStore.getState();
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (node) {
    const patch = clearResourceLimitPatch(node.data as K8sNodeData, itemId);
    if (Object.keys(patch).length > 0) {
      store.updateNodeData(nodeId, patch);
    }
  }

  store.addLog(
    'info',
    `[Resource Limit Detached] "${itemName}" was removed from this node but stays in the shared library.`,
    'UI'
  );
};

/**
 * Registers reusable items embedded in loaded/imported nodes into the global
 * library, so profiles created in one canvas can be attached in every other canvas.
 */
export const registerEmbeddedResourceLimitItems = (nodes: Node[]): number => {
  const store = useFlowStore.getState();
  const library = store.savedResourceLimits || [];
  const { items, added } = mergeEmbeddedResourceLimitItems(nodes, library);

  if (added.length === 0) return 0;

  store.setSavedResourceLimits(items);
  void saveResourceLimitsToLocal(items);
  store.addLog(
    'info',
    `[Resource Limit Library] Registered ${added.length} reusable profile(s) from this architecture.`,
    'UI'
  );
  return added.length;
};

/** Deletes a library item only when no node references it. */
export const deleteResourceLimitLibraryItem = (itemId: string, itemName: string): boolean => {
  const store = useFlowStore.getState();
  const usage = countResourceLimitUsage(store.nodes, itemId);
  if (usage > 0) {
    store.addLog('error', `[Resource Limit In Use] "${itemName}" is used by ${usage} node(s); detach them first.`, 'UI');
    return false;
  }
  store.deleteSavedResourceLimit(itemId);
  void removeResourceLimitFromLocal(itemId);
  store.addLog('info', `[Resource Limit Deleted] Deleted library item "${itemName}"`, 'UI');
  return true;
};

/** Attaches an existing library item to a node without duplicating its values. */
export const attachResourceLimitLibraryItem = (nodeId: string, itemId: string): boolean => {
  const store = useFlowStore.getState();
  const item = store.savedResourceLimits.find((candidate) => candidate.id === itemId);
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (!item || !node) return false;

  const attachedItem = normalizeResourceLimitItem({
    ...item,
    profileName: getActiveProfileName(store.currentProject),
    resourceName: String(node.data?.label || nodeId),
    resourceType: node.type,
  });
  store.updateNodeData(nodeId, {
    ...getResourceLimitPatch(node.data as K8sNodeData, attachedItem, {}),
    resourceLimitOverrides: undefined,
  });
  store.addLog('info', `[Resource Limit Attached] Reused library item "${item.name}" on node ${String(node.data?.label || nodeId)}`, 'UI');
  return true;
};

/** Copies a library item so a node can diverge without editing every consumer. */
export const duplicateResourceLimitLibraryItem = (itemId: string): K8sResourceLimitItem | null => {
  const store = useFlowStore.getState();
  const source = store.savedResourceLimits.find((candidate) => candidate.id === itemId);
  if (!source) return null;

  const copy = normalizeResourceLimitItem({
    ...source,
    id: createResourceLimitItemId(),
    name: `${source.name} copy`,
    updatedAt: Date.now(),
  });
  store.addOrUpdateSavedResourceLimit(copy);
  void persistResourceLimitItem(copy);
  store.addLog('info', `[Resource Limit Duplicated] Created "${copy.name}"`, 'UI');
  return copy;
};

/** Stores only the values that differ from the shared item as node-local overrides. */
export const saveResourceLimitOverride = (nodeId: string, itemId: string, values: K8sResourceLimitItem): boolean => {
  const store = useFlowStore.getState();
  const item = store.savedResourceLimits.find((candidate) => candidate.id === itemId);
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (!item || !node) return false;

  const base = normalizeResourceLimitItem(item);
  const resolved = resolveResourceLimitItem(values);
  if (!resolved) return false;

  const overrides: ResourceLimitOverrides = {};
  for (const key of ['cpuRequest', 'cpuLimit', 'memoryRequest', 'memoryLimit'] as const) {
    if (resolved[key] !== base[key]) overrides[key] = resolved[key];
  }

  store.updateNodeData(nodeId, {
    ...getResourceLimitPatch(node.data as K8sNodeData, item, overrides),
    resourceLimitOverrides: overrides,
  });
  store.addLog('info', `[Resource Limit Override] Applied node-local values for "${item.name}"`, 'UI');
  return true;
};
