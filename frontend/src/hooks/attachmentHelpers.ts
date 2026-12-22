import { useFlowStore } from '@/store';
import { K8sConfigMapItem, K8sSecretItem } from '@/types';
import { extractPodBaseName } from '@/features/workload/podReplicaGroupHelpers';
import {
  emitLiveSecretCommand,
  emitLiveConfigMapCommand,
} from '@/features/terminal';

function matchesAttachedName(name: string, targetLabel: string, target: any): boolean {
  if (name === targetLabel || name === target.id) return true;
  if (target.type === 'Pod' && target.data?.podHash) {
    const baseName = target.data.baseName || extractPodBaseName(target.data);
    const groupLabel = `${baseName}-${target.data.podHash}`;
    return name === groupLabel || targetLabel.startsWith(`${name}-`);
  }
  return false;
}

/** Checks whether a node references the given saved ConfigMap. */
export function isNodeAttachedToConfigMap(
  target: any,
  targetNodeModal: { id: string; label?: string; initialViewMode?: string } | null,
  resourceName?: string
): boolean {
  if (!target || targetNodeModal?.id === 'cluster-storage') return false;
  if (typeof resourceName === 'string') {
    const targetLabel = (target.data?.label as string) || target.id || targetNodeModal.label;
    const attachedNames = resourceName.split(',').map((s) => s.trim()).filter(Boolean);
    return attachedNames.some((name) => matchesAttachedName(name, targetLabel, target));
  }
  return targetNodeModal?.initialViewMode !== 'list';
}

/** Creates a ConfigMap item enriched for attachment pickers. */
export function createEnrichedConfigMapItem(
  cmItem: K8sConfigMapItem,
  target: any,
  isTargetAttached: boolean,
  activeProfileName: string,
  targetLabel: string
): K8sConfigMapItem {
  const profileName = cmItem.profileName || activeProfileName;
  if (!isTargetAttached) {
    return {
      ...cmItem,
      profileName,
      resourceName: undefined,
      resourceType: undefined,
    };
  }
  return {
    ...cmItem,
    profileName,
    resourceName: cmItem.resourceName || targetLabel,
    resourceType: cmItem.resourceType || target?.type || 'Resource',
  };
}

/** Attaches a saved ConfigMap to a node as data. */
export function attachConfigMapToNode(
  target: any,
  cmItem: K8sConfigMapItem,
  enrichedCmItem: K8sConfigMapItem,
  targetLabel: string,
  updateNodeData: (id: string, data: any) => void
) {
  const existingCMs = target.data?.configMaps || [];
  const existingIndex = existingCMs.findIndex(
    (c: K8sConfigMapItem) => c.id === cmItem.id || Boolean(cmItem.name && c.name === cmItem.name)
  );

  let updatedCMs: K8sConfigMapItem[];
  if (existingIndex >= 0) {
    updatedCMs = [...existingCMs];
    updatedCMs[existingIndex] = enrichedCmItem;
  } else {
    updatedCMs = [...existingCMs, enrichedCmItem];
  }

  updateNodeData(target.id, { configMaps: updatedCMs });
  useFlowStore.getState().addLog('info', `[ConfigMap Attached] Attached ConfigMap "${cmItem.name}" to card ${targetLabel}`, 'UI');

  useFlowStore.setState({
    configuringNodeId: target.id,
    configuringEdgeId: null,
    isRightSidebarVisible: true,
    isHistoryViewOpen: false,
  });

  emitLiveConfigMapCommand(cmItem.name, targetLabel);
}

/** Detaches a saved ConfigMap from a node. */
export function detachConfigMapFromNode(
  target: any,
  cmItem: K8sConfigMapItem,
  targetLabel: string,
  updateNodeData: (id: string, data: any) => void
) {
  if (!target) return;
  const existingCMs = target.data?.configMaps || [];
  const filteredCMs = existingCMs.filter(
    (c: K8sConfigMapItem) => c.id !== cmItem.id && c.name !== cmItem.name
  );
  if (filteredCMs.length !== existingCMs.length) {
    updateNodeData(target.id, { configMaps: filteredCMs });
    useFlowStore.getState().addLog(
      'info',
      `[ConfigMap Removed] Removed ConfigMap "${cmItem.name}" from card ${targetLabel}`,
      'UI'
    );
  }
}

/** Creates a Secret item enriched for attachment pickers. */
export function createEnrichedSecretItem(
  secretItem: K8sSecretItem,
  target: any,
  isTargetAttached: boolean,
  activeProfileName: string,
  targetLabel: string
): K8sSecretItem {
  const profileName = secretItem.profileName || activeProfileName;
  if (!isTargetAttached) {
    return {
      ...secretItem,
      profileName,
      resourceName: undefined,
      resourceType: undefined,
    };
  }
  return {
    ...secretItem,
    profileName,
    resourceName: secretItem.resourceName || targetLabel,
    resourceType: secretItem.resourceType || target?.type || 'Resource',
  };
}

/** Attaches a saved Secret to a node as data. */
export function attachSecretToNode(
  target: any,
  secretItem: K8sSecretItem,
  enrichedSecretItem: K8sSecretItem,
  targetLabel: string,
  updateNodeData: (id: string, data: any) => void
) {
  const existingSecrets = target.data?.secrets || [];
  const existingIndex = existingSecrets.findIndex(
    (s: K8sSecretItem) => s.id === secretItem.id || Boolean(secretItem.name && s.name === secretItem.name)
  );

  let updatedSecrets: K8sSecretItem[];
  if (existingIndex >= 0) {
    updatedSecrets = [...existingSecrets];
    updatedSecrets[existingIndex] = enrichedSecretItem;
  } else {
    updatedSecrets = [...existingSecrets, enrichedSecretItem];
  }

  updateNodeData(target.id, { secrets: updatedSecrets });
  useFlowStore.getState().addLog('info', `[Secret Attached] Attached Secret "${secretItem.name}" to card ${targetLabel}`, 'UI');

  useFlowStore.setState({
    configuringNodeId: target.id,
    configuringEdgeId: null,
    isRightSidebarVisible: true,
    isHistoryViewOpen: false,
  });

  emitLiveSecretCommand(secretItem.name, secretItem.type || 'Opaque', targetLabel);
}

/** Detaches a saved Secret from a node. */
export function detachSecretFromNode(
  target: any,
  secretItem: K8sSecretItem,
  targetLabel: string,
  updateNodeData: (id: string, data: any) => void
) {
  if (!target) return;
  const existingSecrets = target.data?.secrets || [];
  const filteredSecrets = existingSecrets.filter(
    (s: K8sSecretItem) => s.id !== secretItem.id && (!secretItem.name || s.name !== secretItem.name)
  );
  if (filteredSecrets.length !== existingSecrets.length) {
    updateNodeData(target.id, { secrets: filteredSecrets });
    useFlowStore.getState().addLog(
      'info',
      `[Secret Detached] Detached Secret "${secretItem.name}" from card ${targetLabel}`,
      'UI'
    );
  }
}
