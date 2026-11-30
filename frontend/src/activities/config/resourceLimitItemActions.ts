/** Shared actions for the reusable resource limit item library. */

import { useFlowStore } from '@/store';
import { K8sNodeData, K8sResourceLimitItem, ResourceLimitOverrides } from '@/types';
import {
  clearResourceLimitPatch,
  countResourceLimitUsage,
  getResourceLimitPatch,
  normalizeResourceLimitItem,
  resolveResourceLimitItem,
} from '@/lib/resourceLimitItems';
import { persistResourceLimitItem, removeResourceLimitFromLocal } from '@/storage/resourceLimitStorage';

/** Generates a collision-safe library item ID. */
export const createResourceLimitItemId = (): string => {
  const cryptoApi = globalThis.crypto;
  return cryptoApi?.randomUUID?.() ?? `res-limit-${cryptoApi?.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()}`;
};

/** Saves an item to the library and optionally makes it the active limit of one node. */
export const saveResourceLimitItem = (item: K8sResourceLimitItem, nodeId?: string): void => {
  const store = useFlowStore.getState();
  const saved = normalizeResourceLimitItem({
    ...item,
    id: item.id || createResourceLimitItemId(),
  });

  store.addOrUpdateSavedResourceLimit(saved);
  void persistResourceLimitItem(saved);

  if (nodeId) {
    const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === nodeId);
    if (node) {
      const data = node.data as K8sNodeData;
      useFlowStore.getState().updateNodeData(nodeId, {
        ...getResourceLimitPatch(data, saved, {}),
        resourceLimitOverrides: undefined,
      });
    }
    store.addLog('info', `[Resource Limit Saved] Saved and attached "${saved.name}"`, 'UI');
  } else {
    store.addLog('info', `[Resource Limit Saved] Saved library item "${saved.name}"`, 'UI');
  }
};

/** Releases a node from an item, deleting the library entry only when nobody else uses it. */
export const detachResourceLimitItem = (nodeId: string, itemId: string, itemName: string): void => {
  const store = useFlowStore.getState();
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (node) {
    const patch = clearResourceLimitPatch(node.data as K8sNodeData, itemId);
    if (Object.keys(patch).length > 0) {
      store.updateNodeData(nodeId, patch);
    }
  }

  const remaining = countResourceLimitUsage(useFlowStore.getState().nodes, itemId);
  if (remaining === 0) {
    store.deleteSavedResourceLimit(itemId);
    void removeResourceLimitFromLocal(itemId);
    store.addLog('info', `[Resource Limit Removed] Deleted unused library item "${itemName}"`, 'UI');
    return;
  }
  store.addLog('info', `[Resource Limit Detached] "${itemName}" is still used by ${remaining} node(s)`, 'UI');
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

  store.updateNodeData(nodeId, {
    ...getResourceLimitPatch(node.data as K8sNodeData, item, {}),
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
