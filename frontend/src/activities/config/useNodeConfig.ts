/**
 * Helpers for Node configuration synchronization and visibility toggles.
 */

import { useFlowStore } from '@/store';
import { sortNodes } from '@/store/helpers';
import { syncDeployment } from '@/store/nodeHelpers';
import { getVisibilityUpdates, getWorkloadUpdates, isPeerPod } from '@/store/handlers/nodeConfigUtils';
import { isDuplicateResourceName } from '@/store/handlers/nodeUtils';
import { syncIngressBackendEdges } from '@/store/handlers/ingressEdgeYaml';
import { extractPodBaseName } from '@/activities/nodes/useBaseNode';
import { generateRandomHash, sanitizeSlug } from '@/lib/utils';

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

  const isStateful = selectedNode.type === 'StatefulSet' || data.workloadType === 'StatefulSet';

  let fallbackHash = '';
  if (data.label?.includes('-')) {
    fallbackHash = data.label.split('-').pop() || '';
  }
  const defaultHash = data.podHash || fallbackHash || generateRandomHash(5);
  const podHash = isStateful ? '' : defaultHash;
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
        return;
      }
      state.updateNodeData(deploymentNode.id, { label: cleanBase });
    } else {
      if (isDuplicateResourceName(cleanBase, 'Pod', selectedNode.parentId, state.nodes, selectedNode.id)) {
        return;
      }
      const currentSuffix = data.replicaSuffix ? `-${data.replicaSuffix}` : '';
      const newLabel = `${cleanBase}-${podHash}${currentSuffix}`;
      updateNodeData(selectedNode.id, {
        baseName: cleanBase,
        label: newLabel,
        podHash,
      });
    }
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
    } else {
      const newHash = generateRandomHash(5);
      const cleanBase = sanitizeSlug(podBaseName) || 'pod';
      const newLabel = `${cleanBase}-${newHash}`;
      updateNodeData(selectedNode.id, {
        baseName: cleanBase,
        label: newLabel,
        podHash: newHash,
      });
    }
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
