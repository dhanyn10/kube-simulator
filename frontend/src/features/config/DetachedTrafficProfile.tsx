import React from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { useSidebarSync } from '@/hooks/useSidebarSync';
import { InternetProfileModal } from './InternetProfileModal';

/**
 * Detached-window host for the Traffic Profile modal. Synchronizes the target
 * Internet node from the main window and forwards node updates back to it.
 */
export const DetachedTrafficProfile: React.FC = () => {
  const nodes = useFlowStore((state) => state.nodes);
  const targetId = useFlowStore((state) => state.internetProfileTargetId);
  const {
    broadcastAttachInternetProfileModal,
    broadcastCloseInternetProfileModal,
    broadcastUpdateNodeData,
  } = useSidebarSync();

  const selectedNode =
    (targetId ? nodes.find((node) => String(node.id) === String(targetId)) : undefined) ||
    nodes.find((node) => node.type === 'Internet') ||
    null;

  const handlePerformUpdate = (updates: any) => {
    const nodeId = selectedNode?.id ?? useFlowStore.getState().internetProfileTargetId;
    if (!nodeId) return;
    useFlowStore.getState().updateNodeData(nodeId, updates);
    broadcastUpdateNodeData(String(nodeId), updates);
  };

  const closeWindow = () => {
    globalThis.setTimeout(() => (globalThis as any).close?.(), 50);
  };

  const handleAttach = () => {
    broadcastAttachInternetProfileModal();
    getBackendGateway().emitEvent('traffic-profile-attach-request');
    closeWindow();
  };

  const handleClose = () => {
    broadcastCloseInternetProfileModal();
    getBackendGateway().emitEvent('traffic-profile-close-request');
    closeWindow();
  };

  return (
    <InternetProfileModal
      isOpen
      detached
      selectedNode={selectedNode}
      performUpdate={handlePerformUpdate}
      onClose={handleClose}
      onAttach={handleAttach}
    />
  );
};
