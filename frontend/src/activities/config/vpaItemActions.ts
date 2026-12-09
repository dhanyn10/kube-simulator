/** Shared actions for the reusable VPA profile library. */

import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { Node } from '@xyflow/react';
import { K8sNodeData, K8sVpaItem } from '@/types';
import { countVpaUsage, mergeEmbeddedVpaItems } from '@/lib/vpaItems';
import {
  persistVpaItem,
  removeVpaFromLocal,
  saveVpasToLocal,
} from '@/storage/vpaStorage';

/** Generates a collision-safe library item ID. */
export const createVpaItemId = (): string => {
  const cryptoApi = globalThis.crypto;
  return cryptoApi?.randomUUID?.() ?? `vpa-${cryptoApi?.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()}`;
};

const withTargetMetadata = (
  item: K8sVpaItem,
  targetNode: Node | undefined,
  nodeId?: string
): K8sVpaItem => {
  const store = useFlowStore.getState();
  return {
    ...item,
    profileName: item.profileName || getActiveProfileName(store.currentProject),
    resourceName: targetNode ? String(targetNode.data?.label || nodeId) : item.resourceName,
    resourceType: targetNode ? targetNode.type : item.resourceType,
  };
};

/** Saves a VPA profile to the library and optionally attaches it to one node. */
export const saveVpaItem = (item: K8sVpaItem, nodeId?: string): void => {
  const store = useFlowStore.getState();
  const targetNode = nodeId ? store.nodes.find((candidate) => candidate.id === nodeId) : undefined;
  const saved = withTargetMetadata(
    {
      ...item,
      id: item.id || createVpaItemId(),
      updatedAt: Date.now(),
    },
    targetNode,
    nodeId
  );

  store.addOrUpdateSavedVpa(saved);
  void persistVpaItem(saved);

  if (!nodeId || !targetNode) {
    store.addLog('info', `[VPA Saved] Saved library profile "${saved.name}"`, 'UI');
    return;
  }

  const attached = withTargetMetadata(saved, targetNode, nodeId);
  const existingVpas = (targetNode.data as K8sNodeData)?.vpas || [];
  const existingIndex = existingVpas.findIndex((vpa) => vpa.id === attached.id);
  const updatedVpas = existingIndex >= 0
    ? existingVpas.map((vpa, index) => (index === existingIndex ? attached : vpa))
    : [...existingVpas, attached];

  useFlowStore.getState().updateNodeData(nodeId, { vpas: updatedVpas });
  store.addLog('info', `[VPA Attached] Attached VPA "${saved.name}" to card ${String(targetNode.data?.label || nodeId)}`, 'UI');
};

/** Releases a node from a VPA profile. The shared library item is intentionally kept. */
export const detachVpaItem = (nodeId: string, vpaId: string, vpaName: string): void => {
  const store = useFlowStore.getState();
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (node) {
    const vpas = (node.data as K8sNodeData)?.vpas || [];
    const updated = vpas.filter((vpa) => vpa.id !== vpaId);
    if (updated.length !== vpas.length) {
      store.updateNodeData(nodeId, { vpas: updated });
    }
  }

  store.addLog(
    'info',
    `[VPA Detached] "${vpaName}" was removed from this node but stays in the shared library.`,
    'UI'
  );
};

/**
 * Registers reusable VPA profiles embedded in loaded/imported nodes into the global
 * library, so profiles created in one canvas can be attached in every other canvas.
 */
export const registerEmbeddedVpaItems = (nodes: Node[]): number => {
  const store = useFlowStore.getState();
  const library = store.savedVpas || [];
  const { items, added } = mergeEmbeddedVpaItems(nodes, library);

  if (added.length === 0) return 0;

  store.setSavedVpas(items);
  void saveVpasToLocal(items);
  store.addLog(
    'info',
    `[VPA Library] Registered ${added.length} reusable profile(s) from this architecture.`,
    'UI'
  );
  return added.length;
};

/** Deletes a library profile only when no node references it. */
export const deleteVpaLibraryItem = (itemId: string, itemName: string): boolean => {
  const store = useFlowStore.getState();
  const usage = countVpaUsage(store.nodes, itemId);
  if (usage > 0) {
    store.addLog('error', `[VPA In Use] "${itemName}" is used by ${usage} node(s); detach them first.`, 'UI');
    return false;
  }
  store.deleteSavedVpa(itemId);
  void removeVpaFromLocal(itemId);
  store.addLog('info', `[VPA Deleted] Deleted library profile "${itemName}"`, 'UI');
  return true;
};

/** Attaches an existing library profile to a node without duplicating its values. */
export const attachVpaLibraryItem = (nodeId: string, itemId: string): boolean => {
  const store = useFlowStore.getState();
  const item = store.savedVpas.find((candidate) => candidate.id === itemId);
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (!item || !node) return false;

  const attached = withTargetMetadata(item, node, nodeId);
  const existingVpas = (node.data as K8sNodeData)?.vpas || [];
  const withoutItem = existingVpas.filter((vpa) => vpa.id !== attached.id);
  store.updateNodeData(nodeId, { vpas: [...withoutItem, attached] });
  store.addLog('info', `[VPA Attached] Reused library profile "${item.name}" on node ${String(node.data?.label || nodeId)}`, 'UI');
  return true;
};

/** Copies a library profile so a node can diverge without editing every consumer. */
export const duplicateVpaLibraryItem = (itemId: string): K8sVpaItem | null => {
  const store = useFlowStore.getState();
  const source = store.savedVpas.find((candidate) => candidate.id === itemId);
  if (!source) return null;

  const copy: K8sVpaItem = {
    ...source,
    id: createVpaItemId(),
    name: `${source.name} copy`,
    updatedAt: Date.now(),
  };
  store.addOrUpdateSavedVpa(copy);
  void persistVpaItem(copy);
  store.addLog('info', `[VPA Duplicated] Created "${copy.name}"`, 'UI');
  return copy;
};
