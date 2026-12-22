import { useFlowStore } from '@/store';
import { K8sRoleItem, K8sConfigMapItem, K8sSecretItem, K8sHpaItem, K8sVpaItem, K8sResourceLimitItem, K8sNodeData } from '@/types';
import { persistConfigMapItem } from '@/storage/configMapStorage';
import { persistSecretItem } from '@/storage/secretStorage';
import { saveResourceLimitItem } from '@/features/workload/resourceLimitItemActions';
import { saveHpaItem } from '@/features/workload/hpaItemActions';
import { saveVpaItem } from '@/features/workload/vpaItemActions';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';
import { getActiveProfileName } from '@/store/useFlowStore';
import { emitLiveRoleCommand, emitLiveHpaCommand } from '@/features/terminal';
import {
  isNodeAttachedToConfigMap,
  createEnrichedConfigMapItem,
  attachConfigMapToNode,
  detachConfigMapFromNode,
  createEnrichedSecretItem,
  attachSecretToNode,
  detachSecretFromNode,
} from './attachmentHelpers';

/** Hook exposing ConfigMap and Secret attachment handlers. */
export function useAttachmentHandlers() {
  const nodes = useFlowStore((state) => state.nodes);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const roleModalTargetNode = useFlowStore((state) => state.roleModalTargetNode);
  const setRoleModalTargetNode = useFlowStore((state) => state.setRoleModalTargetNode);
  const configMapModalTargetNode = useFlowStore((state) => state.configMapModalTargetNode);
  const setConfigMapModalTargetNode = useFlowStore((state) => state.setConfigMapModalTargetNode);
  const secretModalTargetNode = useFlowStore((state) => state.secretModalTargetNode);
  const setSecretModalTargetNode = useFlowStore((state) => state.setSecretModalTargetNode);
  const hpaModalTargetNode = useFlowStore((state) => state.hpaModalTargetNode);
  const setHpaModalTargetNode = useFlowStore((state) => state.setHpaModalTargetNode);
  const vpaModalTargetNode = useFlowStore((state) => state.vpaModalTargetNode);
  const setVpaModalTargetNode = useFlowStore((state) => state.setVpaModalTargetNode);
  const resourceLimitModalTargetNode = useFlowStore((state) => state.resourceLimitModalTargetNode);
  const setResourceLimitModalTargetNode = useFlowStore((state) => state.setResourceLimitModalTargetNode);

  const handleRoleSave = (roleItem: K8sRoleItem) => {
    if (!roleModalTargetNode) return;
    const target = nodes.find((n) => n.id === roleModalTargetNode.id);
    if (!target) return;

    const existingRoles = (target.data as K8sNodeData).roles || [];
    const existingIndex = existingRoles.findIndex((r: K8sRoleItem) => r.id === roleItem.id);
    let updatedRoles: K8sRoleItem[];

    if (existingIndex >= 0) {
      updatedRoles = [...existingRoles];
      updatedRoles[existingIndex] = roleItem;
    } else {
      updatedRoles = [...existingRoles, roleItem];
    }

    updateNodeData(target.id, { roles: updatedRoles });
    useFlowStore.getState().addLog('info', `[Role Attached] Attached role "${roleItem.name}" to card ${roleModalTargetNode.label}`, 'UI');
    setRoleModalTargetNode(null);

    useFlowStore.setState({
      configuringNodeId: target.id,
      configuringEdgeId: null,
      isRightSidebarVisible: true,
      isHistoryViewOpen: false,
    });

    // Auto-emit live kubectl command
    emitLiveRoleCommand(roleItem.name, roleModalTargetNode.label);
  };

  const handleSecretSave = (secretItem: K8sSecretItem) => {
    if (!secretModalTargetNode) return;
    const currentProject = useFlowStore.getState().currentProject;
    const activeProfileName = getActiveProfileName(currentProject);

    const target = nodes.find((n) => n.id === secretModalTargetNode.id) || null;
    const targetLabel = (target?.data?.label as string) || target?.id || secretModalTargetNode.label;
    const isTargetStillAttached = isNodeAttachedToConfigMap(target, secretModalTargetNode, secretItem.resourceName);

    const enrichedSecretItem = createEnrichedSecretItem(
      secretItem,
      target,
      isTargetStillAttached,
      activeProfileName,
      targetLabel
    );

    if (target && isTargetStillAttached) {
      attachSecretToNode(target, secretItem, enrichedSecretItem, targetLabel, updateNodeData);
    } else {
      detachSecretFromNode(target, secretItem, targetLabel, updateNodeData);
      useFlowStore.getState().addLog('info', `[Secret Saved] Saved Secret "${secretItem.name}" to local storage`, 'UI');
    }

    useFlowStore.getState().addOrUpdateSavedSecret(enrichedSecretItem);
    void persistSecretItem(enrichedSecretItem);
    setSecretModalTargetNode({ id: 'cluster-storage', label: 'Cluster Secrets', initialViewMode: 'list' });
  };

  const handleConfigMapSave = (cmItem: K8sConfigMapItem) => {
    if (!configMapModalTargetNode) return;
    const currentProject = useFlowStore.getState().currentProject;
    const activeProfileName = getActiveProfileName(currentProject);

    const target = nodes.find((n) => n.id === configMapModalTargetNode.id) || null;
    const targetLabel = (target?.data?.label as string) || target?.id || configMapModalTargetNode.label;
    const isTargetStillAttached = isNodeAttachedToConfigMap(target, configMapModalTargetNode, cmItem.resourceName);

    const enrichedCmItem = createEnrichedConfigMapItem(
      cmItem,
      target,
      isTargetStillAttached,
      activeProfileName,
      targetLabel
    );

    if (target && isTargetStillAttached) {
      attachConfigMapToNode(target, cmItem, enrichedCmItem, targetLabel, updateNodeData);
    } else {
      detachConfigMapFromNode(target, cmItem, targetLabel, updateNodeData);
      useFlowStore.getState().addLog('info', `[ConfigMap Saved] Saved ConfigMap "${cmItem.name}" to local storage`, 'UI');
    }

    useFlowStore.getState().addOrUpdateSavedConfigMap(enrichedCmItem);
    void persistConfigMapItem(enrichedCmItem);
    setConfigMapModalTargetNode({ id: 'cluster-storage', label: 'Cluster ConfigMaps', initialViewMode: 'list' });
  };

  const handleHpaSave = (hpaItem: K8sHpaItem) => {
    if (!hpaModalTargetNode) return;
    if (hpaModalTargetNode.id === 'cluster-storage') {
      saveHpaItem(hpaItem);
      setHpaModalTargetNode(null);
      return;
    }
    const target = nodes.find((n) => n.id === hpaModalTargetNode.id);
    if (!target) return;

    saveHpaItem(hpaItem, target.id);
    setHpaModalTargetNode(null);

    useFlowStore.setState({
      configuringNodeId: target.id,
      configuringEdgeId: null,
      isRightSidebarVisible: true,
      isHistoryViewOpen: false,
    });

    // Auto-emit live kubectl command
    emitLiveHpaCommand(
      hpaItem.name,
      hpaModalTargetNode.label,
      hpaItem.minReplicas || HPA_DEFAULT_MIN_REPLICAS,
      hpaItem.maxReplicas || HPA_DEFAULT_MAX_REPLICAS,
      hpaItem.targetCPU || HPA_DEFAULT_TARGET_CPU
    );
  };

  const handleVpaSave = (vpaItem: K8sVpaItem) => {
    if (!vpaModalTargetNode) return;
    // Cluster-scoped targets only save the reusable profile, no node to attach to.
    if (vpaModalTargetNode.id.startsWith('cluster-')) {
      saveVpaItem(vpaItem);
      setVpaModalTargetNode(null);
      return;
    }
    const target = nodes.find((n) => n.id === vpaModalTargetNode.id);
    if (!target) return;

    saveVpaItem(vpaItem, target.id);
    setVpaModalTargetNode(null);

    useFlowStore.setState({
      configuringNodeId: target.id,
      configuringEdgeId: null,
      isRightSidebarVisible: true,
      isHistoryViewOpen: false,
    });
  };

  const handleResourceLimitSave = (resItem: K8sResourceLimitItem) => {
    if (!resourceLimitModalTargetNode) return;
    const isClusterTarget = resourceLimitModalTargetNode.id === 'cluster-storage';
    const targetId = isClusterTarget ? undefined : resourceLimitModalTargetNode.id;

    if (targetId) {
      const targetExists = useFlowStore.getState().nodes.some((candidate) => candidate.id === targetId);
      if (!targetExists) return;
    }

    saveResourceLimitItem(resItem, targetId);
    setResourceLimitModalTargetNode(null);

    if (targetId) {
      useFlowStore.setState({
        configuringNodeId: targetId,
        configuringEdgeId: null,
        isRightSidebarVisible: true,
        isHistoryViewOpen: false,
      });
    }
  };

  return {
    roleModalTargetNode,
    setRoleModalTargetNode,
    configMapModalTargetNode,
    setConfigMapModalTargetNode,
    secretModalTargetNode,
    setSecretModalTargetNode,
    hpaModalTargetNode,
    setHpaModalTargetNode,
    vpaModalTargetNode,
    setVpaModalTargetNode,
    resourceLimitModalTargetNode,
    setResourceLimitModalTargetNode,
    handleRoleSave,
    handleConfigMapSave,
    handleSecretSave,
    handleHpaSave,
    handleVpaSave,
    handleResourceLimitSave,
  };
}

export type AttachmentHandlers = ReturnType<typeof useAttachmentHandlers>;
