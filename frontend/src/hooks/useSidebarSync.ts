import { useEffect, useRef } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { subscribeNodeRuntimeStore } from '@/domain/k8s/simulationRuntimeStore';
import { logger } from '@/features/logging/logger';
import { K8sResourceType } from '@/types';
import {
  SIDEBAR_CHANNEL_NAME,
  applyDetachedSettings,
  attachInternetProfileModalToMainWindow,
  attachSidebarToMainWindow,
  closeInternetProfileModal,
  closeTrafficProfileWindowProgrammatically,
  consumeProgrammaticTrafficProfileClose,
  createSettingsSyncSubscriber,
  handleDetachedMessage,
  handleMainWindowMessage,
  openModalRequest,
  resetInternetProfileModalAfterDetachedClose,
  type SidebarSyncMessage,
} from './sidebarSyncHelpers';

export { SIDEBAR_CHANNEL_NAME, isDetachedRightWindow, sanitizeForBroadcast } from './sidebarSyncHelpers';
export type { SidebarSyncMessage } from './sidebarSyncHelpers';

/**
 * Hook to manage two-way synchronization between the main window and
 * detached sidebar/traffic-profile windows (left: Components, right: Configuration).
 */
export const useSidebarSync = () => {
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
    channelRef.current = channel;
    const gw = getBackendGateway();

    const searchParams = new URLSearchParams(globalThis.location?.search || '');
    const mode = searchParams.get('mode');
    const isDetachedSidebar = mode === 'sidebar-left' || mode === 'sidebar-right';
    const isDetachedTrafficProfile = mode === 'traffic-profile';
    const isDetachedWindow = isDetachedSidebar || isDetachedTrafficProfile;

    if (isDetachedSidebar) {
      // In detached window, request current state snapshot from main window
      channel.postMessage({ type: 'SYNC_STATE', side: mode === 'sidebar-left' ? 'left' : 'right' });
    } else if (isDetachedTrafficProfile) {
      channel.postMessage({ type: 'SYNC_STATE' });
    }

    const handleMessage = (event: MessageEvent<SidebarSyncMessage>) => {
      const msg = event.data;
      if (!msg?.type) return;

      if (isDetachedTrafficProfile && msg.type === 'CLOSE_TRAFFIC_PROFILE_WINDOW') {
        (globalThis as any).close?.();
        return;
      }

      const store = useFlowStore.getState();
      if (isDetachedWindow) {
        // --- Detached Window Handlers ---
        handleDetachedMessage(msg, store);
      } else {
        // --- Main Window Handlers ---
        handleMainWindowMessage(msg, channel, store, gw);
      }
    };

    channel.onmessage = handleMessage;

    // Broadcast selecting changes (Settings etc.) to detached windows when needed.
    const syncSubscriber = createSettingsSyncSubscriber(channel, gw);
    const unsubStore = isDetachedWindow ? () => {} : useFlowStore.subscribe(syncSubscriber);
    // Runtime metrics live outside the flow store; keep the profile clock sync live.
    const unsubRuntime = isDetachedWindow
      ? () => {}
      : subscribeNodeRuntimeStore(() => syncSubscriber(useFlowStore.getState()));

    // In detached windows, apply selecting changes reported by the main window.
    const unsubSettings = gw.onEvent('sidebar-settings-selected', (nodeId: string | null, edgeId: string | null) => {
      if (isDetachedSidebar) {
        applyDetachedSettings(nodeId ?? null, edgeId ?? null);
      }
    });

    // Listen to native window close event from backend
    const unsubClose = gw.onEvent('sidebar-detached-closed', (side: any) => {
      if (side === 'left') {
        useFlowStore.getState().setSidebarDetached(false);
      } else if (side === 'right') {
        useFlowStore.getState().setRightSidebarDetached(false);
      }
    });

    const unsubOpen = gw.onEvent('sidebar-detached-open', (side: any) => {
      if (side === 'left') {
        useFlowStore.getState().setSidebarDetached(true);
      } else if (side === 'right') {
        useFlowStore.getState().setRightSidebarDetached(true);
      }
    });

    // Wails event transport (fallback when BroadcastChannel doesn't cross windows)
    const unsubModalReq = gw.onEvent('sidebar-modal-request', (modalId: string) => {
      if (!isDetachedWindow && modalId) {
        openModalRequest(modalId, null, gw);
      }
    });

    // Wails event transport for attach: detached windows reattach through the main window.
    const unsubAttachReq = gw.onEvent('sidebar-attach-request', (side: string | null) => {
      if (!isDetachedWindow && (side === 'left' || side === 'right')) {
        attachSidebarToMainWindow(side, useFlowStore.getState(), gw);
      }
    });

    const unsubTrafficAttachReq = gw.onEvent('traffic-profile-attach-request', () => {
      if (!isDetachedWindow) {
        attachInternetProfileModalToMainWindow(useFlowStore.getState(), gw);
      }
    });

    const unsubTrafficCloseReq = gw.onEvent('traffic-profile-close-request', () => {
      if (!isDetachedWindow) {
        closeInternetProfileModal(useFlowStore.getState(), gw);
      }
    });

    const unsubTrafficClosed = gw.onEvent('traffic-profile-detached-closed', () => {
      if (isDetachedWindow) return;
      if (consumeProgrammaticTrafficProfileClose()) return;
      resetInternetProfileModalAfterDetachedClose(useFlowStore.getState());
    });

    // When the main window reloads or closes while the detached Traffic
    // Profile is open, close the popup and clear the modal state so no
    // orphaned window/state remains.
    const handleMainWindowUnload = () => {
      const store = useFlowStore.getState();
      if (!store.isInternetProfileModalDetached) return;
      channel.postMessage({ type: 'CLOSE_TRAFFIC_PROFILE_WINDOW' });
      void closeTrafficProfileWindowProgrammatically(gw).catch((err) => {
        logger.warn('[sidebarSync] Failed to close Traffic Profile window on unload:', err);
      });
      resetInternetProfileModalAfterDetachedClose(store);
    };
    if (!isDetachedWindow) {
      globalThis.addEventListener('pagehide', handleMainWindowUnload);
      globalThis.addEventListener('beforeunload', handleMainWindowUnload);
    }

    return () => {
      if (!isDetachedWindow) {
        globalThis.removeEventListener('pagehide', handleMainWindowUnload);
        globalThis.removeEventListener('beforeunload', handleMainWindowUnload);
      }
      channel.close();
      unsubClose();
      unsubOpen();
      unsubModalReq();
      unsubAttachReq();
      unsubTrafficAttachReq();
      unsubTrafficCloseReq();
      unsubTrafficClosed();
      unsubStore();
      unsubRuntime();
      unsubSettings();
    };
  }, []);

  const broadcastAddNode = (nodeType: K8sResourceType) => {
    channelRef.current?.postMessage({ type: 'ADD_NODE', nodeType });
  };

  const broadcastModalRequest = (modalId: string, nodeId?: string | null) => {
    channelRef.current?.postMessage({ type: 'MODAL_REQUEST', modalId, nodeId: nodeId ?? undefined });
  };

  const broadcastAttachSidebar = (side: 'left' | 'right') => {
    channelRef.current?.postMessage({ type: 'ATTACH_SIDEBAR', side });
  };

  const broadcastAttachInternetProfileModal = () => {
    channelRef.current?.postMessage({ type: 'ATTACH_INTERNET_PROFILE_MODAL' });
  };

  const broadcastCloseInternetProfileModal = () => {
    channelRef.current?.postMessage({ type: 'CLOSE_INTERNET_PROFILE_MODAL' });
  };

  const broadcastTrafficProfileDetachedClosed = () => {
    channelRef.current?.postMessage({ type: 'TRAFFIC_PROFILE_DETACHED_CLOSED' });
  };

  const broadcastUpdateNodeData = (nodeId: string, data: any) => {
    channelRef.current?.postMessage({ type: 'UPDATE_NODE_DATA', nodeId, data });
  };

  return {
    broadcastAddNode,
    broadcastAttachSidebar,
    broadcastAttachInternetProfileModal,
    broadcastCloseInternetProfileModal,
    broadcastTrafficProfileDetachedClosed,
    broadcastModalRequest,
    broadcastUpdateNodeData,
  };
};
