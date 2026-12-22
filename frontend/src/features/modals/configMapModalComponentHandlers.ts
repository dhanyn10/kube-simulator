/**
 * Action handlers for ConfigMapModal (component attach/remove and import from
 * existing ConfigMap). Kept free of JSX so the modal component stays a thin
 * composition layer.
 */

import type { Dispatch, SetStateAction } from 'react';
import type { K8sConfigMapItem, K8sNodeData } from '@/types';
import type { ComponentOption } from '@/features/ui/formTypes';
import { getPodReplicaGroupInfo } from '@/features/workload/podReplicaGroupHelpers';
import { persistConfigMapItem } from '@/storage/configMapStorage';
import { useFlowStore } from '@/store';
import type { ConfigRow } from './configMapModalHelpers';
import { mergeAttachedComponents } from './configMapModalActions';

type AddLog = (level: 'info' | 'warn' | 'error', message: string, category?: string) => void;
type UpdateNodeData = (id: string, data: any) => void;

export interface ComponentActionBaseDeps {
  readonly nodes: any[];
  readonly activeItem: K8sConfigMapItem | null;
  readonly initialConfigMap?: K8sConfigMapItem | null;
  readonly cmId: string;
  readonly cmName: string;
  readonly rows: readonly ConfigRow[];
  readonly currentProfileName: string;
  readonly attachedComponents: readonly ComponentOption[];
  readonly updateNodeData: UpdateNodeData;
  readonly addLog: AddLog;
  readonly setActiveItem: Dispatch<SetStateAction<K8sConfigMapItem | null>>;
  readonly setAttachedComponents: Dispatch<SetStateAction<ComponentOption[]>>;
}

export function removeComponentFromConfigMap(
  componentId: string,
  deps: ComponentActionBaseDeps
): void {
  const {
    nodes,
    activeItem,
    initialConfigMap,
    cmId,
    cmName,
    rows,
    currentProfileName,
    attachedComponents,
    updateNodeData,
    addLog,
    setActiveItem,
    setAttachedComponents,
  } = deps;

  const targetCmId = activeItem?.id || initialConfigMap?.id;
  const oldCmName = initialConfigMap?.name || activeItem?.name;
  const targetNodes = nodes.filter((n) => {
    if (n.id === componentId) return true;
    const groupInfo = getPodReplicaGroupInfo(n);
    return groupInfo.isGroup && groupInfo.groupKey === componentId;
  });

  const removedKeys = new Set(
    [targetCmId, cmName, oldCmName].filter((key): key is string => Boolean(key))
  );

  targetNodes.forEach((node) => {
    const currentList: K8sConfigMapItem[] = (node.data as K8sNodeData)?.configMaps || [];
    const updatedList = currentList.filter(
      (c) => ![c.id, c.name].some((value) => removedKeys.has(value))
    );
    updateNodeData(node.id, { configMaps: updatedList });
    addLog(
      'info',
      `[ConfigMap] Removed attached component '${node.data?.label || node.id}' from ConfigMap '${cmName}'`,
      'UI'
    );
  });

  const remaining = attachedComponents.filter((c) => c.id !== componentId);
  setAttachedComponents(remaining);

  const targetId = targetCmId || cmId;
  const updatedRaw: K8sConfigMapItem = {
    ...activeItem,
    id: targetId,
    name: cmName.trim() || targetId,
    configData: rows.map((r) => ({ key: r.key, value: r.value })),
    profileName: activeItem?.profileName || currentProfileName,
    resourceName: remaining.length > 0 ? remaining.map((r) => r.label).join(', ') : '',
    resourceType: remaining.length > 0 ? remaining[0].type : undefined,
  };
  useFlowStore.getState().addOrUpdateSavedConfigMap(updatedRaw);
  void persistConfigMapItem(updatedRaw);

  setActiveItem(updatedRaw);
}

export function attachComponentToConfigMap(
  comp: ComponentOption,
  deps: ComponentActionBaseDeps
): void {
  const {
    nodes,
    activeItem,
    initialConfigMap,
    cmId,
    cmName,
    rows,
    currentProfileName,
    attachedComponents,
    updateNodeData,
    addLog,
    setActiveItem,
    setAttachedComponents,
  } = deps;

  const targetNodes = nodes.filter((n) => {
    if (n.id === comp.id) return true;
    const groupInfo = getPodReplicaGroupInfo(n);
    return groupInfo.isGroup && groupInfo.groupKey === comp.id;
  });
  const primaryNode = targetNodes[0];
  const targetLabel = comp.label;
  const targetType = primaryNode.type;

  const targetId = activeItem?.id || initialConfigMap?.id || cmId;
  const effectiveName = cmName.trim() || targetId;
  const updatedCm: K8sConfigMapItem = {
    ...activeItem,
    id: targetId,
    name: effectiveName,
    configData: rows.map((r) => ({ key: r.key, value: r.value })),
    profileName: activeItem?.profileName || currentProfileName,
    resourceName: targetLabel,
    resourceType: targetType,
  };

  targetNodes.forEach((node) => {
    const currentCMs: K8sConfigMapItem[] = (node.data as K8sNodeData)?.configMaps || [];
    const exists = currentCMs.some((c) => c.id === targetId || (cmName && c.name === cmName));
    const updatedCMs = exists
      ? currentCMs.map((c) => (c.id === targetId || (cmName && c.name === cmName) ? updatedCm : c))
      : [...currentCMs, updatedCm];
    updateNodeData(node.id, { configMaps: updatedCMs });
  });

  useFlowStore.getState().addOrUpdateSavedConfigMap(updatedCm);
  void persistConfigMapItem(updatedCm);
  if (!activeItem) setActiveItem(updatedCm);

  const nextAttached = [...attachedComponents.filter((c) => c.id !== comp.id), comp];
  setAttachedComponents(nextAttached);
  addLog(
    'info',
    `[ConfigMap] Attached ConfigMap '${cmName}' to component '${targetLabel}'`,
    'UI'
  );
}

export interface UseExistingConfigMapDeps {
  readonly nodes: any[];
  readonly attachedComponents: readonly ComponentOption[];
  readonly targetNodeLabel?: string;
  readonly targetNodeId: string | null;
  readonly loadConfigMap: (item: K8sConfigMapItem | null) => void;
  readonly setSelectedProfile: Dispatch<SetStateAction<string>>;
  readonly setAttachedComponents: Dispatch<SetStateAction<ComponentOption[]>>;
  readonly setIsImportDropdownOpen: Dispatch<SetStateAction<boolean>>;
  readonly addLog: AddLog;
}

export function selectExistingConfigMap(sourceCm: K8sConfigMapItem, deps: UseExistingConfigMapDeps): void {
  const {
    nodes,
    attachedComponents,
    targetNodeLabel,
    targetNodeId,
    loadConfigMap,
    setSelectedProfile,
    setAttachedComponents,
    setIsImportDropdownOpen,
    addLog,
  } = deps;

  loadConfigMap(sourceCm);
  if (sourceCm.profileName) {
    setSelectedProfile(sourceCm.profileName);
  }

  const nextAttached = mergeAttachedComponents(
    attachedComponents,
    sourceCm,
    nodes
  );
  setAttachedComponents(nextAttached);
  setIsImportDropdownOpen(false);
  addLog(
    'info',
    `[ConfigMap] Selected existing ConfigMap '${sourceCm.name}' for component '${targetNodeLabel || targetNodeId || 'canvas'}'`,
    'UI'
  );
}
