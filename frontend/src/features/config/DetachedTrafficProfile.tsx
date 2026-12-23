import React, { useEffect, useRef } from 'react';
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
  const intentionalCloseRef = useRef(false);
  const closeNotifiedRef = useRef(false);
  const {
    broadcastAttachInternetProfileModal,
    broadcastCloseInternetProfileModal,
    broadcastTrafficProfileDetachedClosed,
    broadcastUpdateNodeData,
    broadcastSimulationControl,
  } = useSidebarSync();
  const broadcastClosedRef = useRef(broadcastTrafficProfileDetachedClosed);
  broadcastClosedRef.current = broadcastTrafficProfileDetachedClosed;

  useEffect(() => {
    const handlePageHide = () => {
      if (intentionalCloseRef.current || closeNotifiedRef.current) return;
      closeNotifiedRef.current = true;
      broadcastClosedRef.current();
    };
    globalThis.addEventListener('pagehide', handlePageHide);
    globalThis.addEventListener('beforeunload', handlePageHide);
    return () => {
      globalThis.removeEventListener('pagehide', handlePageHide);
      globalThis.removeEventListener('beforeunload', handlePageHide);
    };
  }, []);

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
    intentionalCloseRef.current = true;
    broadcastAttachInternetProfileModal();
    getBackendGateway().emitEvent('traffic-profile-attach-request');
    closeWindow();
  };

  const handleClose = () => {
    intentionalCloseRef.current = true;
    broadcastCloseInternetProfileModal();
    getBackendGateway().emitEvent('traffic-profile-close-request');
    closeWindow();
  };

  const simulationActions = {
    startSimulation: () => broadcastSimulationControl('start'),
    pauseSimulation: () => broadcastSimulationControl('pause'),
    stopSimulation: () => broadcastSimulationControl('stop'),
    setSimulationSpeed: (speed: 1 | 5 | 10) => broadcastSimulationControl('speed', speed),
  };

  return (
    <InternetProfileModal
      isOpen
      detached
      selectedNode={selectedNode}
      performUpdate={handlePerformUpdate}
      onClose={handleClose}
      onAttach={handleAttach}
      simulationActions={simulationActions}
    />
  );
};
