/**
 * Action handlers for ConfigMapModal (list navigation and save). Kept free of
 * JSX so the modal component stays a thin composition layer.
 */

import type { Dispatch, SetStateAction } from 'react';
import type { K8sConfigMapItem } from '@/types';
import { sanitizeConfigKey } from '@/lib/configKey';
import type { ComponentOption } from '@/types/formTypes';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import type { ConfigRow } from './configMapModalHelpers';
import { buildConfigMapItem } from './configMapModalHelpers';
import {
  findAllAttachedComponents,
  removeConfigMapFromNodeOrStore,
  syncNodesConfigMap,
} from './configMapModalActions';
import type { ConfigMapModalMode } from './configMapModalActions';

type AddLog = (level: 'info' | 'warn' | 'error', message: string, category?: string) => void;
type UpdateNodeData = (id: string, data: any) => void;

export interface EditFromListDeps {
  readonly nodes: any[];
  readonly loadConfigMap: (item: K8sConfigMapItem | null) => void;
  readonly setAttachedComponents: Dispatch<SetStateAction<ComponentOption[]>>;
  readonly setMode: Dispatch<SetStateAction<ConfigMapModalMode>>;
}

export function editConfigMapFromList(item: OverviewItem, deps: EditFromListDeps): void {
  const { nodes, loadConfigMap, setAttachedComponents, setMode } = deps;
  loadConfigMap(item.rawItem);
  const comps = findAllAttachedComponents(
    item.rawItem.id,
    item.rawItem.name,
    nodes,
    item.rawItem.resourceName || (item.ownerNode.id !== 'cluster-storage' ? item.ownerNode.label : undefined)
  );
  setAttachedComponents(comps);
  setMode('form');
}

export interface AddNewFromListDeps {
  readonly loadConfigMap: (item: K8sConfigMapItem | null) => void;
  readonly setAttachedComponents: Dispatch<SetStateAction<ComponentOption[]>>;
  readonly setMode: Dispatch<SetStateAction<ConfigMapModalMode>>;
}

export function addNewConfigMapFromList({ loadConfigMap, setAttachedComponents, setMode }: AddNewFromListDeps): void {
  loadConfigMap(null);
  setAttachedComponents([]);
  setMode('form');
}

export interface DeleteFromListDeps {
  readonly nodes: any[];
  readonly updateNodeData: UpdateNodeData;
  readonly deleteSavedConfigMap: (id: string) => void;
  readonly addLog: AddLog;
}

export function deleteConfigMapFromList(item: OverviewItem, deps: DeleteFromListDeps): void {
  const { nodes, updateNodeData, deleteSavedConfigMap, addLog } = deps;
  removeConfigMapFromNodeOrStore(item, nodes, updateNodeData, deleteSavedConfigMap, addLog);
}

export interface SaveConfigMapDeps {
  readonly nodes: any[];
  readonly rows: readonly ConfigRow[];
  readonly activeItem: K8sConfigMapItem | null;
  readonly initialConfigMap?: K8sConfigMapItem | null;
  readonly cmId: string;
  readonly cmName: string;
  readonly attachedComponents: readonly ComponentOption[];
  readonly selectedProfile: string;
  readonly updateNodeData: UpdateNodeData;
  readonly onSave: (configMapItem: K8sConfigMapItem) => void;
  readonly setActiveItem: Dispatch<SetStateAction<K8sConfigMapItem | null>>;
  readonly setAttachedComponents: Dispatch<SetStateAction<ComponentOption[]>>;
  readonly setMode: Dispatch<SetStateAction<ConfigMapModalMode>>;
}

export function saveConfigMapModal(deps: SaveConfigMapDeps): void {
  const {
    nodes,
    rows,
    activeItem,
    initialConfigMap,
    cmId,
    cmName,
    attachedComponents,
    selectedProfile,
    updateNodeData,
    onSave,
    setActiveItem,
    setAttachedComponents,
    setMode,
  } = deps;

  const validRows = rows
    .map((r) => ({ key: sanitizeConfigKey(r.key), value: r.value }))
    .filter((r) => r.key !== '');
  const targetId = activeItem?.id || initialConfigMap?.id || cmId;
  const effectiveName = cmName.trim() || targetId;
  const oldCmName = initialConfigMap?.name || activeItem?.name;
  const baseItem = buildConfigMapItem(targetId, effectiveName, validRows);

  const hasAttached = attachedComponents.length > 0;
  const targetResName = hasAttached ? attachedComponents.map((c) => c.label).join(', ') : '';
  const targetResType = hasAttached ? attachedComponents[0].type : undefined;
  const resolvedProfile = selectedProfile || activeItem?.profileName;

  const configMapItem: K8sConfigMapItem = {
    ...activeItem,
    ...baseItem,
    ...(resolvedProfile ? { profileName: resolvedProfile } : undefined),
    resourceName: targetResName,
    resourceType: targetResType,
  };

  const attachedIds = new Set(attachedComponents.map((c) => c.id));
  syncNodesConfigMap(nodes, targetId, cmName, oldCmName, configMapItem, attachedIds, updateNodeData);

  onSave(configMapItem);
  setActiveItem(null);
  setAttachedComponents([]);
  setMode('list');
}
