/** Shared actions for the reusable HPA profile library. */

import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { Node } from '@xyflow/react';
import { K8sHpaItem, K8sNodeData } from '@/types';
import { countHpaUsage, mergeEmbeddedHpaItems } from '@/lib/hpaItems';
import {
  persistHpaItem,
  removeHpaFromLocal,
  saveHpasToLocal,
} from '@/storage/hpaStorage';

/** Generates a collision-safe library item ID. */
export const createHpaItemId = (): string => {
  const cryptoApi = globalThis.crypto;
  return cryptoApi?.randomUUID?.() ?? `hpa-${cryptoApi?.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()}`;
};

const withTargetMetadata = (
  item: K8sHpaItem,
  targetNode: Node | undefined,
  nodeId?: string
): K8sHpaItem => {
  const store = useFlowStore.getState();
  return {
    ...item,
    profileName: item.profileName || getActiveProfileName(store.currentProject),
    resourceName: targetNode ? String(targetNode.data?.label || nodeId) : item.resourceName,
    resourceType: targetNode ? targetNode.type : item.resourceType,
  };
};

/** Saves an HPA profile to the library and optionally attaches it to one node. */
export const saveHpaItem = (item: K8sHpaItem, nodeId?: string): void => {
  const store = useFlowStore.getState();
  const targetNode = nodeId ? store.nodes.find((candidate) => candidate.id === nodeId) : undefined;
  const saved = withTargetMetadata(
    {
      ...item,
      id: item.id || createHpaItemId(),
      updatedAt: Date.now(),
    },
    targetNode,
    nodeId
  );

  store.addOrUpdateSavedHpa(saved);
  void persistHpaItem(saved);

  if (!nodeId || !targetNode) {
    store.addLog('info', `[HPA Saved] Saved library profile "${saved.name}"`, 'UI');
    return;
  }

  const attached = withTargetMetadata(saved, targetNode, nodeId);
  const existingHpas = (targetNode.data as K8sNodeData)?.hpas || [];
  const existingIndex = existingHpas.findIndex((hpa) => hpa.id === attached.id);
  const updatedHpas = existingIndex >= 0
    ? existingHpas.map((hpa, index) => (index === existingIndex ? attached : hpa))
    : [...existingHpas, attached];

  useFlowStore.getState().updateNodeData(nodeId, { hpas: updatedHpas });
  store.addLog('info', `[HPA Attached] Attached HPA "${saved.name}" to card ${String(targetNode.data?.label || nodeId)}`, 'UI');
};

/** Releases a node from an HPA profile. The shared library item is intentionally kept. */
export const detachHpaItem = (nodeId: string, hpaId: string, hpaName: string): void => {
  const store = useFlowStore.getState();
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (node) {
    const hpas = (node.data as K8sNodeData)?.hpas || [];
    const updated = hpas.filter((hpa) => hpa.id !== hpaId);
    if (updated.length !== hpas.length) {
      store.updateNodeData(nodeId, { hpas: updated });
    }
  }

  store.addLog(
    'info',
    `[HPA Detached] "${hpaName}" was removed from this node but stays in the shared library.`,
    'UI'
  );
};

/**
 * Registers reusable HPA profiles embedded in loaded/imported nodes into the global
 * library, so profiles created in one canvas can be attached in every other canvas.
 */
export const registerEmbeddedHpaItems = (nodes: Node[]): number => {
  const store = useFlowStore.getState();
  const library = store.savedHpas || [];
  const { items, added } = mergeEmbeddedHpaItems(nodes, library);

  if (added.length === 0) return 0;

  store.setSavedHpas(items);
  void saveHpasToLocal(items);
  store.addLog(
    'info',
    `[HPA Library] Registered ${added.length} reusable profile(s) from this architecture.`,
    'UI'
  );
  return added.length;
};

/** Deletes a library profile only when no node references it. */
export const deleteHpaLibraryItem = (itemId: string, itemName: string): boolean => {
  const store = useFlowStore.getState();
  const usage = countHpaUsage(store.nodes, itemId);
  if (usage > 0) {
    store.addLog('error', `[HPA In Use] "${itemName}" is used by ${usage} node(s); detach them first.`, 'UI');
    return false;
  }
  store.deleteSavedHpa(itemId);
  void removeHpaFromLocal(itemId);
  store.addLog('info', `[HPA Deleted] Deleted library profile "${itemName}"`, 'UI');
  return true;
};

/** Attaches an existing library profile to a node without duplicating its values. */
export const attachHpaLibraryItem = (nodeId: string, itemId: string): boolean => {
  const store = useFlowStore.getState();
  const item = store.savedHpas.find((candidate) => candidate.id === itemId);
  const node = store.nodes.find((candidate) => candidate.id === nodeId);
  if (!item || !node) return false;

  const attached = withTargetMetadata(item, node, nodeId);
  const existingHpas = (node.data as K8sNodeData)?.hpas || [];
  const withoutItem = existingHpas.filter((hpa) => hpa.id !== attached.id);
  store.updateNodeData(nodeId, { hpas: [...withoutItem, attached] });
  store.addLog('info', `[HPA Attached] Reused library profile "${item.name}" on node ${String(node.data?.label || nodeId)}`, 'UI');
  return true;
};

/** Copies a library profile so a node can diverge without editing every consumer. */
export const duplicateHpaLibraryItem = (itemId: string): K8sHpaItem | null => {
  const store = useFlowStore.getState();
  const source = store.savedHpas.find((candidate) => candidate.id === itemId);
  if (!source) return null;

  const copy: K8sHpaItem = {
    ...source,
    id: createHpaItemId(),
    name: `${source.name} copy`,
    updatedAt: Date.now(),
  };
  store.addOrUpdateSavedHpa(copy);
  void persistHpaItem(copy);
  store.addLog('info', `[HPA Duplicated] Created "${copy.name}"`, 'UI');
  return copy;
};
