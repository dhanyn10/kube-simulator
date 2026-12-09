import { useState } from 'react';
import { useFlowStore } from '@/store';
import { K8sNodeData, K8sConfigMapItem } from '@/types';

export interface BaseResourceItem {
  id: string;
  name: string;
}

/**
 * Shared state and handlers for the attached-resource editors of a workload
 * card (ConfigMaps, Secrets, HPAs, Roles, resource limits, and similar).
 *
 * Reads the current items from `data[resourceKey]`, owns the edit/list modal
 * visibility, and persists add/update/delete operations either through the
 * optional callbacks or by writing the updated array back to the node.
 *
 * @param data - Node data that owns the attached resource array.
 * @param nodeId - ID of the node being configured.
 * @param resourceKey - `K8sNodeData` key holding the array of attached items.
 * @param resourceName - Display name used in log messages (e.g. `'Secret'`).
 * @param logResourceName - Optional lower-case log label; defaults to `resourceName.toLowerCase()`.
 * @param onSaveItem - Optional custom save handler; when omitted, items are upserted in the store.
 * @param onDeleteItem - Optional custom delete handler; when omitted, the item is filtered out in the store.
 * @returns Object with the item list, modal state, target node label, and the
 * add/edit/delete/save handlers.
 * @remarks Without a custom save handler, saving a ConfigMap whose
 * `resourceName` no longer references this node removes it instead.
 */
export function useAttachedResourceSettings<T extends BaseResourceItem>(
  data: K8sNodeData,
  nodeId: string,
  resourceKey: keyof K8sNodeData,
  resourceName: string,
  logResourceName?: string,
  onSaveItem?: (item: T) => void,
  onDeleteItem?: (itemId: string, itemName: string) => void
) {
  const colorMode = useFlowStore((state) => state.colorMode);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const addLog = useFlowStore((state) => state.addLog);

  const [editingItem, setEditingItem] = useState<T | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isListModalOpen, setIsListModalOpen] = useState(false);

  const rawItems = data[resourceKey];
  const items: T[] = Array.isArray(rawItems) ? (rawItems as unknown as T[]) : [];

  const logLabel = logResourceName || resourceName.toLowerCase();

  const handleOpenEdit = (item: T) => {
    setEditingItem(item);
    setIsEditModalOpen(true);
  };

  const handleAddNew = () => {
    setEditingItem(null);
    setIsEditModalOpen(true);
  };

  const handleDeleteItem = (itemId: string, itemName: string) => {
    if (onDeleteItem) {
      onDeleteItem(itemId, itemName);
      return;
    }
    const updated = items.filter((item) => item.id !== itemId);
    updateNodeData(nodeId, { [resourceKey]: updated });
    addLog('info', `[${resourceName} Removed] Removed ${logLabel} "${itemName}" from node`, 'UI');
  };

  const handleSaveItem = (item: T) => {
    if (onSaveItem) {
      onSaveItem(item);
      setIsEditModalOpen(false);
      return;
    }
    const cmResourceName = (item as any).resourceName;
    if (resourceKey === 'configMaps') {
      const isAttachedToThisNode = Boolean(
        typeof cmResourceName === 'string' &&
        cmResourceName.split(',').map((s) => s.trim()).some((name) => name === targetNodeLabel || name === nodeId)
      );
      if (!isAttachedToThisNode) {
        const filtered = items.filter((i) => i.id !== item.id && i.name !== item.name);
        updateNodeData(nodeId, { [resourceKey]: filtered as unknown as K8sConfigMapItem[] });
        addLog('info', `[${resourceName} Removed] Removed ${logLabel} "${item.name}" from node`, 'UI');
        setIsEditModalOpen(false);
        return;
      }
    }

    const existingIndex = items.findIndex((i) => i.id === item.id);
    let updated: T[];
    if (existingIndex >= 0) {
      updated = [...items];
      updated[existingIndex] = item;
    } else {
      updated = [...items, item];
    }
    updateNodeData(nodeId, { [resourceKey]: updated });
    addLog('info', `[${resourceName} Saved] Updated ${logLabel} "${item.name}"`, 'UI');
    setIsEditModalOpen(false);
  };

  const targetNodeLabel = data.label || nodeId;

  return {
    colorMode,
    items,
    editingItem,
    isEditModalOpen,
    setIsEditModalOpen,
    isListModalOpen,
    setIsListModalOpen,
    targetNodeLabel,
    handleOpenEdit,
    handleAddNew,
    handleDeleteItem,
    handleSaveItem,
  };
}
