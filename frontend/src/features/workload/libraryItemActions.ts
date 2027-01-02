/**
 * Generic actions shared by the reusable HPA/VPA profile libraries.
 *
 * The two libraries only differ in their store collection, node attachment
 * field, storage adapter, and log labels. This factory keeps that behaviour in
 * one place so both stay consistent.
 */

import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';

/** Minimum metadata every reusable library item exposes. */
interface ReusableLibraryItem {
  id: string;
  name: string;
  profileName?: string;
  resourceName?: string;
  resourceType?: string;
  updatedAt?: number;
}

/** Store, storage, and log adapter for one item kind (HPA or VPA). */
interface LibraryItemAdapter<T extends ReusableLibraryItem> {
  /** Human-readable label used in log messages, e.g. `HPA`. */
  label: string;
  /** Prefix for generated IDs, e.g. `hpa`. */
  idPrefix: string;
  /** Node data field holding attached items. */
  attachmentKey: 'hpas' | 'vpas' | 'roles';
  getLibrary: () => T[];
  setLibrary: (items: T[]) => void;
  addOrUpdate: (item: T) => void;
  deleteItem: (id: string) => void;
  countUsage: (nodes: Node[], id: string) => number;
  mergeEmbedded: (nodes: Node[], library: T[]) => { items: T[]; added: T[] };
  persist: (item: T) => Promise<unknown>;
  removeFromLocal: (idOrName: string) => Promise<unknown> | void;
  saveAllToLocal: (items: T[]) => Promise<unknown>;
}

/** Actions returned by {@link createLibraryItemActions}. */
interface LibraryItemActions<T extends ReusableLibraryItem> {
  createItemId: () => string;
  saveItem: (item: T, nodeId?: string) => void;
  detachItem: (nodeId: string, itemId: string, itemName: string) => void;
  registerEmbeddedItems: (nodes: Node[]) => number;
  deleteLibraryItem: (itemId: string, itemName: string) => boolean;
  attachLibraryItem: (nodeId: string, itemId: string) => boolean;
  duplicateLibraryItem: (itemId: string) => T | null;
}

const readAttached = <T extends ReusableLibraryItem>(node: Node, key: 'hpas' | 'vpas' | 'roles'): T[] => {
  const attached: unknown = (node.data as K8sNodeData)?.[key];
  return Array.isArray(attached) ? (attached as T[]) : [];
};

/**
 * Builds the save/detach/register/delete/attach/duplicate actions for one
 * reusable library kind.
 *
 * @param adapter Store, storage, and log hooks for the concrete item type.
 * @returns Bound actions that keep the original HPA/VPA behaviour intact.
 */
export const createLibraryItemActions = <T extends ReusableLibraryItem>(
  adapter: LibraryItemAdapter<T>
): LibraryItemActions<T> => {
  const withTargetMetadata = (item: T, targetNode: Node | undefined, nodeId?: string): T => {
    const store = useFlowStore.getState();
    return {
      ...item,
      profileName: item.profileName || getActiveProfileName(store.currentProject),
      resourceName: targetNode ? String(targetNode.data?.label || nodeId) : item.resourceName,
      resourceType: targetNode ? targetNode.type : item.resourceType,
    };
  };

  const createItemId = (): string => {
    const cryptoApi = globalThis.crypto;
    return cryptoApi?.randomUUID?.() ?? `${adapter.idPrefix}-${cryptoApi?.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()}`;
  };

  const saveItem = (item: T, nodeId?: string): void => {
    const store = useFlowStore.getState();
    const targetNode = nodeId ? store.nodes.find((candidate) => candidate.id === nodeId) : undefined;
    const saved = withTargetMetadata(
      { ...item, id: item.id || createItemId(), updatedAt: Date.now() },
      targetNode,
      nodeId
    );

    adapter.addOrUpdate(saved);
    void adapter.persist(saved);

    if (!nodeId || !targetNode) {
      store.addLog('info', `[${adapter.label} Saved] Saved library profile "${saved.name}"`, 'UI');
      return;
    }

    const attached = withTargetMetadata(saved, targetNode, nodeId);
    const existing = readAttached<T>(targetNode, adapter.attachmentKey);
    const existingIndex = existing.findIndex((candidate) => candidate.id === attached.id);
    const updated = existingIndex >= 0
      ? existing.map((candidate, index) => (index === existingIndex ? attached : candidate))
      : [...existing, attached];

    useFlowStore.getState().updateNodeData(nodeId, { [adapter.attachmentKey]: updated });
    store.addLog('info', `[${adapter.label} Attached] Attached ${adapter.label} "${saved.name}" to card ${String(targetNode.data?.label || nodeId)}`, 'UI');
  };

  const detachItem = (nodeId: string, itemId: string, itemName: string): void => {
    const store = useFlowStore.getState();
    const node = store.nodes.find((candidate) => candidate.id === nodeId);
    if (node) {
      const attached = readAttached<T>(node, adapter.attachmentKey);
      const updated = attached.filter((item) => item.id !== itemId);
      if (updated.length !== attached.length) {
        store.updateNodeData(nodeId, { [adapter.attachmentKey]: updated });
      }
    }

    store.addLog(
      'info',
      `[${adapter.label} Detached] "${itemName}" was removed from this node but stays in the shared library.`,
      'UI'
    );
  };

  const registerEmbeddedItems = (nodes: Node[]): number => {
    const store = useFlowStore.getState();
    const library = adapter.getLibrary() || [];
    const { items, added } = adapter.mergeEmbedded(nodes, library);

    if (added.length === 0) return 0;

    adapter.setLibrary(items);
    void adapter.saveAllToLocal(items);
    store.addLog(
      'info',
      `[${adapter.label} Library] Registered ${added.length} reusable profile(s) from this architecture.`,
      'UI'
    );
    return added.length;
  };

  const deleteLibraryItem = (itemId: string, itemName: string): boolean => {
    const store = useFlowStore.getState();
    const usage = adapter.countUsage(store.nodes, itemId);
    if (usage > 0) {
      store.addLog('error', `[${adapter.label} In Use] "${itemName}" is used by ${usage} node(s); detach them first.`, 'UI');
      return false;
    }
    adapter.deleteItem(itemId);
    void adapter.removeFromLocal(itemId);
    store.addLog('info', `[${adapter.label} Deleted] Deleted library profile "${itemName}"`, 'UI');
    return true;
  };

  const attachLibraryItem = (nodeId: string, itemId: string): boolean => {
    const store = useFlowStore.getState();
    const item = adapter.getLibrary().find((candidate) => candidate.id === itemId);
    const node = store.nodes.find((candidate) => candidate.id === nodeId);
    if (!item || !node) return false;

    const attached = withTargetMetadata(item, node, nodeId);
    const existing = readAttached<T>(node, adapter.attachmentKey);
    const withoutItem = existing.filter((candidate) => candidate.id !== attached.id);
    store.updateNodeData(nodeId, { [adapter.attachmentKey]: [...withoutItem, attached] });
    store.addLog('info', `[${adapter.label} Attached] Reused library profile "${item.name}" on node ${String(node.data?.label || nodeId)}`, 'UI');
    return true;
  };

  const duplicateLibraryItem = (itemId: string): T | null => {
    const store = useFlowStore.getState();
    const source = adapter.getLibrary().find((candidate) => candidate.id === itemId);
    if (!source) return null;

    const copy: T = {
      ...source,
      id: createItemId(),
      name: `${source.name} copy`,
      updatedAt: Date.now(),
    };
    adapter.addOrUpdate(copy);
    void adapter.persist(copy);
    store.addLog('info', `[${adapter.label} Duplicated] Created "${copy.name}"`, 'UI');
    return copy;
  };

  return {
    createItemId,
    saveItem,
    detachItem,
    registerEmbeddedItems,
    deleteLibraryItem,
    attachLibraryItem,
    duplicateLibraryItem,
  };
};
