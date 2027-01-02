/**
 * Helpers for Node configuration synchronization and visibility toggles.
 */

import { useFlowStore } from '@/store';
import { sortNodes } from '@/features/canvas/helpers';
import { syncDeployment } from '@/store/nodeHelpers';
import { getVisibilityUpdates, getWorkloadUpdates, isPeerPod } from '@/features/nodes/nodeConfigUtils';
import { isDuplicateResourceName } from '@/features/nodes/nodeUtils';
import { syncIngressBackendEdges } from '@/features/config/ingressEdgeYaml';
import { extractPodBaseName } from '@/domain/k8s/podReplicaGroupHelpers';
import { resolveEffectiveWorkloadKind } from '@/lib/serviceTargetPortResolver';
import { buildPodLabel, generateRandomHash, resolvePodHash, sanitizeSlug } from '@/lib/utils';

/**
 * Applies a display or YAML settings change to every peer Pod of the selected
 * node and to its parent workload card.
 *
 * @param selectedNode - Node the user edited.
 * @param additionalUpdates - Extra data merged into each synced node (for
 * example visibility side effects derived from the toggled field).
 * @param nextSettings - New `displaySettings` or `yamlSettings` object to apply.
 * @param settingKey - Which settings bag is being synchronized.
 * @param data - Current node data; forwarded wholesale when syncing YAML settings.
 * @returns Nothing; matching nodes are updated directly in the flow store.
 * @remarks Peers are matched with `isPeerPod`; the parent is only touched when
 * the node has a `parentId` that still exists.
 */
export const syncPeersAndParent = (
  selectedNode: any,
  additionalUpdates: any,
  nextSettings: any,
  settingKey: 'displaySettings' | 'yamlSettings',
  data: any
) => {
  const state = useFlowStore.getState();
  const updateNodeData = state.updateNodeData;

  state.nodes.forEach((n: any) => {
    if (isPeerPod(n, selectedNode, data.label)) {
      updateNodeData(n.id, {
        ...(settingKey === 'yamlSettings' ? data : {}),
        ...additionalUpdates,
        [settingKey]: nextSettings,
      });
    }
  });

  if (selectedNode.parentId) {
    const parent = state.nodes.find((n: any) => n.id === selectedNode.parentId);
    if (parent) {
      updateNodeData(parent.id, {
        ...(settingKey === 'yamlSettings' ? data : {}),
        ...additionalUpdates,
        [settingKey]: nextSettings,
      });
    }
  }
};

/**
 * Propagates Pod-level edits up to the parent controller card.
 *
 * @param selectedNode - Pod node that was edited.
 * @param updates - Data patch already applied to the Pod.
 * @returns Nothing; the parent is updated in the flow store.
 * @remarks No-op unless the node is a Pod with an existing parent. Only
 * resource, image, status, runtime, webserver, and workload-type keys are
 * copied; a `baseName` change also renames the parent label.
 */
export const syncParentPodUpdates = (selectedNode: any, updates: any) => {
  if (selectedNode.type !== 'Pod' || !selectedNode.parentId) return;
  const state = useFlowStore.getState();
  const parent = state.nodes.find((n: any) => n.id === selectedNode.parentId);
  if (!parent) return;

  const syncData: any = {};
  const syncKeys = ['cpuLimit', 'memoryLimit', 'image', 'status', 'webserver', 'runtime', 'workloadType'];
  syncKeys.forEach((key) => {
    if (key in updates) syncData[key] = updates[key];
  });
  if (updates.baseName) {
    syncData.label = updates.baseName;
    syncData.baseName = updates.baseName;
  }
  if (Object.keys(syncData).length > 0) {
    state.updateNodeData(parent.id, syncData);
  }
};

/**
 * State and handlers for the node configuration panel: visibility toggles, YAML
 * toggles, workload/Pod data updates, and Pod naming.
 *
 * @param selectedNode - Node currently being configured.
 * @returns Current node data, the effective Pod hash and base name, plus
 * handlers to rename the Pod base name, randomize its hash, toggle badge/YAML
 * sections, and apply data updates.
 * @remarks Side effects include syncing peers and the parent card, refreshing
 * ingress backend edges, and re-laying out the controller's Pods when the hash
 * is randomized.
 */
export const useNodeConfigHandler = (selectedNode: any) => {
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const data = selectedNode.data;

  const toggleVisibility = (field: string) => {
    const currentSettings = data.displaySettings || {};
    const nextVisibility = currentSettings[field] === false;
    const additionalUpdates = getVisibilityUpdates(field, nextVisibility, data);
    const nextSettings = { ...currentSettings, [field]: nextVisibility };

    updateNodeData(selectedNode.id, { ...data, ...additionalUpdates, displaySettings: nextSettings });
    syncPeersAndParent(selectedNode, additionalUpdates, nextSettings, 'displaySettings', data);
  };

  const toggleYaml = (field: string) => {
    const currentSettings = data.yamlSettings || {};
    const nextYaml = currentSettings[field] === false;
    const nextSettings = { ...currentSettings, [field]: nextYaml };

    updateNodeData(selectedNode.id, { ...data, yamlSettings: nextSettings });
    syncPeersAndParent(selectedNode, {}, nextSettings, 'yamlSettings', data);
    if (selectedNode.type === 'Ingress' && field === 'backendService') {
      syncIngressBackendEdges(selectedNode, { ...data, yamlSettings: nextSettings }, nextYaml);
    }
  };

  const performUpdate = (updates: any) => {
    let nextData = { ...data, ...updates };

    if (['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(selectedNode.type)) {
      nextData = getWorkloadUpdates(selectedNode.type, data, updates);
    }

    updateNodeData(selectedNode.id, nextData);
    syncParentPodUpdates(selectedNode, updates);
    if (selectedNode.type === 'Ingress') {
      syncIngressBackendEdges(selectedNode, nextData, nextData.yamlSettings?.backendService !== false);
    }
  };

  const isStateful = resolveEffectiveWorkloadKind(selectedNode) === 'StatefulSet';

  const podHash = resolvePodHash(data, isStateful);
  const podBaseName = data.baseName || extractPodBaseName(data);

  const updatePodBaseName = (newBase: string) => {
    const cleanBase = sanitizeSlug(newBase) || 'pod';
    const state = useFlowStore.getState();
    let deploymentNode = ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(selectedNode.type) ? selectedNode : null;
    if (!deploymentNode && selectedNode.parentId) {
      deploymentNode = state.nodes.find((n: any) => n.id === selectedNode.parentId) || null;
    }

    if (deploymentNode) {
      if (isDuplicateResourceName(cleanBase, deploymentNode.type, deploymentNode.parentId, state.nodes, deploymentNode.id)) {
        state.addLog?.('warn', `[Validation] Cannot rename: ${deploymentNode.type} '${cleanBase}' already exists in this namespace.`, 'UI');
        return;
      }
      state.updateNodeData(deploymentNode.id, { label: cleanBase });
      return;
    }

    if (isDuplicateResourceName(cleanBase, 'Pod', selectedNode.parentId, state.nodes, selectedNode.id)) {
      state.addLog?.('warn', `[Validation] Cannot rename: Pod '${cleanBase}' already exists in this namespace.`, 'UI');
      return;
    }
    const newLabel = buildPodLabel(cleanBase, podHash, data.replicaSuffix);
    updateNodeData(selectedNode.id, {
      baseName: cleanBase,
      label: newLabel,
      podHash,
    });
  };

  const randomizePodHash = () => {
    const state = useFlowStore.getState();
    let deploymentNode = ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(selectedNode.type) ? selectedNode : null;
    if (!deploymentNode && selectedNode.parentId) {
      deploymentNode = state.nodes.find((n: any) => n.id === selectedNode.parentId) || null;
    }

    if (deploymentNode) {
      const { updatedDeployment, laidOut } = syncDeployment(deploymentNode, state.nodes, 0, () => state, undefined, true);
      const others = state.nodes.filter((n: any) => n.id !== deploymentNode.id && n.parentId !== deploymentNode.id);
      const nextNodes = sortNodes([...others, updatedDeployment, ...laidOut]);
      state.setNodes(nextNodes);
      return;
    }

    const newHash = generateRandomHash(5);
    const cleanBase = sanitizeSlug(podBaseName) || 'pod';
    const newLabel = buildPodLabel(cleanBase, newHash, data.replicaSuffix);
    updateNodeData(selectedNode.id, {
      baseName: cleanBase,
      label: newLabel,
      podHash: newHash,
    });
  };

  return {
    data,
    podHash,
    podBaseName,
    updatePodBaseName,
    toggleVisibility,
    toggleYaml,
    performUpdate,
    randomizePodHash,
  };
};
