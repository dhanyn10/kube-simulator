import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useSidebarSync,
  isDetachedRightWindow,
  SIDEBAR_CHANNEL_NAME,
  SidebarSyncMessage,
} from '@/hooks/useSidebarSync';
import { useFlowStore } from '@/store';
import { getBackendGateway, setBackendGateway, resetBackendGateway, MockBackendGateway } from '@/gateway';

describe('useSidebarSync', () => {
  let originalLocation: Location;

  beforeEach(() => {
    vi.clearAllMocks();
    setBackendGateway(new MockBackendGateway());
    originalLocation = globalThis.location;

    useFlowStore.setState({
      colorMode: 'dark',
      configuringNodeId: null,
      configuringEdgeId: null,
      nodes: [],
      edges: [],
      isSidebarVisible: true,
      isRightSidebarVisible: true,
      isSidebarDetached: false,
      isRightSidebarDetached: false,
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      internetProfileTargetId: null,
      isKubeIamModalOpen: false,
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
      savedResourceLimits: [],
      isWorkerBudgetModalOpen: false,
      configMapModalTargetNode: null,
      secretModalTargetNode: null,
      activeOverviewModal: null,
    });
  });

  afterEach(() => {
    resetBackendGateway();
    globalThis.location = originalLocation;
  });

  const setLocationSearch = (search: string) => {
    // @ts-ignore
    delete globalThis.location;
    globalThis.location = { ...originalLocation, search } as Location;
  };

  describe('isDetachedRightWindow', () => {
    it('returns true when mode query param is sidebar-right', () => {
      setLocationSearch('?mode=sidebar-right');
      expect(isDetachedRightWindow()).toBe(true);
    });

    it('returns false when mode query param is sidebar-left, other, or missing', () => {
      setLocationSearch('?mode=sidebar-left');
      expect(isDetachedRightWindow()).toBe(false);

      setLocationSearch('?mode=monitoring');
      expect(isDetachedRightWindow()).toBe(false);

      setLocationSearch('');
      expect(isDetachedRightWindow()).toBe(false);
    });
  });

  describe('Main Window mode (mode is not detached sidebar)', () => {
    it('initializes and provides broadcast helpers that send messages to BroadcastChannel', async () => {
      setLocationSearch('');
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const received: SidebarSyncMessage[] = [];
      channel.onmessage = (e) => received.push(e.data);

      const { result, unmount } = renderHook(() => useSidebarSync());

      await act(async () => {
        result.current.broadcastAddNode('Pod');
        result.current.broadcastAttachSidebar('left');
        result.current.broadcastAttachInternetProfileModal();
        result.current.broadcastCloseInternetProfileModal();
        result.current.broadcastModalRequest('KUBE_IAM', 'node-1');
        result.current.broadcastModalRequest('WORKER_BUDGET');
        result.current.broadcastUpdateNodeData('node-1', { label: 'updated-node' });
        result.current.broadcastSimulationControl('pause');
        result.current.broadcastSimulationControl('speed', 5);
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(received).toEqual(
        expect.arrayContaining([
          { type: 'ADD_NODE', nodeType: 'Pod' },
          { type: 'ATTACH_SIDEBAR', side: 'left' },
          { type: 'ATTACH_INTERNET_PROFILE_MODAL' },
          { type: 'CLOSE_INTERNET_PROFILE_MODAL' },
          { type: 'MODAL_REQUEST', modalId: 'KUBE_IAM', nodeId: 'node-1' },
          { type: 'MODAL_REQUEST', modalId: 'WORKER_BUDGET', nodeId: undefined },
          { type: 'UPDATE_NODE_DATA', nodeId: 'node-1', data: { label: 'updated-node' } },
          { type: 'SIMULATION_CONTROL', action: 'pause', speed: undefined },
          { type: 'SIMULATION_CONTROL', action: 'speed', speed: 5 },
        ])
      );

      channel.close();
      unmount();
    });

    it('responds to SYNC_STATE message by posting sanitized STATE_UPDATE to BroadcastChannel', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        colorMode: 'light',
        configuringNodeId: 'node-10',
        configuringEdgeId: 'edge-20',
        nodes: [
          {
            id: 'node-10',
            type: 'Pod',
            data: { label: 'test-pod', fnProp: () => {} },
            position: { x: 0, y: 0 },
          } as any,
        ],
        edges: [
          {
            id: 'edge-20',
            source: 'node-10',
            target: 'node-20',
            onClick: () => {},
          } as any,
        ],
      });

      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      let capturedStateUpdate: any = null;
      channel.onmessage = (e) => {
        if (e.data.type === 'STATE_UPDATE') {
          capturedStateUpdate = e.data.state;
        }
      };

      const { unmount } = renderHook(() => useSidebarSync());

      await act(async () => {
        channel.postMessage({ type: 'SYNC_STATE', side: 'right' });
        await new Promise((r) => setTimeout(r, 30));
      });

      expect(capturedStateUpdate).toBeDefined();
      expect(capturedStateUpdate.colorMode).toBe('light');
      expect(capturedStateUpdate.configuringNodeId).toBe('node-10');
      expect(capturedStateUpdate.configuringEdgeId).toBe('edge-20');
      expect(capturedStateUpdate.internetProfileTargetId).toBeNull();
      expect(capturedStateUpdate.isInternetProfileModalDetached).toBe(false);
      expect(capturedStateUpdate.isSimulating).toBe(false);
      expect(capturedStateUpdate.isPaused).toBe(false);
      expect(capturedStateUpdate.simulationSpeed).toBe(1);
      // Function properties should have been stripped by sanitizeForBroadcast
      expect(capturedStateUpdate.nodes[0].data.fnProp).toBeUndefined();
      expect(capturedStateUpdate.nodes[0].data.label).toBe('test-pod');
      expect(capturedStateUpdate.edges[0].onClick).toBeUndefined();

      channel.close();
      unmount();
    });

    it('broadcasts simulation state changes while Traffic Profile is detached', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        isInternetProfileModalDetached: true,
        isSimulating: false,
        isPaused: false,
        simulationSpeed: 1,
      });

      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const updates: any[] = [];
      channel.onmessage = (e) => {
        if (e.data.type === 'STATE_UPDATE') updates.push(e.data.state);
      };

      const { unmount } = renderHook(() => useSidebarSync());

      await act(async () => {
        useFlowStore.setState({ isSimulating: true, isPaused: true, simulationSpeed: 5 });
        await new Promise((r) => setTimeout(r, 30));
      });

      const last = updates[updates.length - 1];
      expect(last).toBeDefined();
      expect(last.isSimulating).toBe(true);
      expect(last.isPaused).toBe(true);
      expect(last.simulationSpeed).toBe(5);

      channel.close();
      unmount();
    });

    it('handles SIMULATION_CONTROL messages from detached traffic profile windows', async () => {
      setLocationSearch('');
      const startSpy = vi.spyOn(useFlowStore.getState(), 'startSimulation').mockImplementation(() => {});
      const pauseSpy = vi.spyOn(useFlowStore.getState(), 'pauseSimulation').mockImplementation(() => {});
      const stopSpy = vi.spyOn(useFlowStore.getState(), 'stopSimulation').mockImplementation(() => {});
      const speedSpy = vi.spyOn(useFlowStore.getState(), 'setSimulationSpeed').mockImplementation(() => {});

      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'SIMULATION_CONTROL', action: 'start' });
        channel.postMessage({ type: 'SIMULATION_CONTROL', action: 'resume' });
        channel.postMessage({ type: 'SIMULATION_CONTROL', action: 'pause' });
        channel.postMessage({ type: 'SIMULATION_CONTROL', action: 'stop' });
        channel.postMessage({ type: 'SIMULATION_CONTROL', action: 'speed', speed: 10 });
        await new Promise((r) => setTimeout(r, 30));
      });

      expect(startSpy).toHaveBeenCalledTimes(2);
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(speedSpy).toHaveBeenCalledWith(10);

      startSpy.mockRestore();
      pauseSpy.mockRestore();
      stopSpy.mockRestore();
      speedSpy.mockRestore();
      channel.close();
      unmount();
    });

    it('handles ADD_NODE and UPDATE_NODE_DATA messages from BroadcastChannel', async () => {
      setLocationSearch('');
      const addNodeSpy = vi.spyOn(useFlowStore.getState(), 'addNode');
      const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');

      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        // Valid ADD_NODE
        channel.postMessage({ type: 'ADD_NODE', nodeType: 'Deployment' });
        // Invalid ADD_NODE without nodeType
        channel.postMessage({ type: 'ADD_NODE' });

        // Valid UPDATE_NODE_DATA
        channel.postMessage({ type: 'UPDATE_NODE_DATA', nodeId: 'dep-1', data: { replicas: 3 } });
        // Invalid UPDATE_NODE_DATA without data
        channel.postMessage({ type: 'UPDATE_NODE_DATA', nodeId: 'dep-1' });

        await new Promise((r) => setTimeout(r, 30));
      });

      expect(addNodeSpy).toHaveBeenCalledTimes(1);
      expect(addNodeSpy).toHaveBeenCalledWith('Deployment');

      expect(updateNodeDataSpy).toHaveBeenCalledTimes(1);
      expect(updateNodeDataSpy).toHaveBeenCalledWith('dep-1', { replicas: 3 });

      channel.close();
      unmount();
    });

    it('opens the cluster VPA list modal on MODAL_REQUEST', async () => {
      setLocationSearch('');
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'VPA_LIST' });
        await new Promise((r) => setTimeout(r, 30));
      });

      expect(useFlowStore.getState().vpaModalTargetNode).toEqual({
        id: 'cluster-scaling',
        label: 'Cluster VPAs',
        initialViewMode: 'list',
      });

      channel.close();
      unmount();
    });

    it('handles ATTACH_SIDEBAR messages for left, right, and invalid sides', async () => {
      setLocationSearch('');
      const gw = getBackendGateway();
      const closeSidebarSpy = vi.spyOn(gw, 'closeSidebarWindow').mockResolvedValue(true);

      useFlowStore.setState({
        isSidebarDetached: true,
        isSidebarVisible: false,
        isRightSidebarDetached: true,
        isRightSidebarVisible: false,
      });

      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      // Attach left
      await act(async () => {
        channel.postMessage({ type: 'ATTACH_SIDEBAR', side: 'left' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isSidebarDetached).toBe(false);
      expect(useFlowStore.getState().isSidebarVisible).toBe(true);
      expect(closeSidebarSpy).toHaveBeenCalledWith('left');

      // Attach right
      await act(async () => {
        channel.postMessage({ type: 'ATTACH_SIDEBAR', side: 'right' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isRightSidebarDetached).toBe(false);
      expect(useFlowStore.getState().isRightSidebarVisible).toBe(true);
      expect(closeSidebarSpy).toHaveBeenCalledWith('right');

      // Invalid side without side property
      closeSidebarSpy.mockClear();
      await act(async () => {
        channel.postMessage({ type: 'ATTACH_SIDEBAR' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(closeSidebarSpy).not.toHaveBeenCalled();

      channel.close();
      unmount();
    });

    it('handles closeSidebarWindow promise rejection safely in attachSidebarToMainWindow', async () => {
      setLocationSearch('');
      const gw = getBackendGateway();
      vi.spyOn(gw, 'closeSidebarWindow').mockRejectedValue(new Error('Window already closed'));

      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'ATTACH_SIDEBAR', side: 'left' });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().isSidebarDetached).toBe(false);

      channel.close();
      unmount();
    });

    it('handles MODAL_REQUEST messages for all supported modal types', async () => {
      setLocationSearch('');
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      // 1. INTERNET_PROFILE_MODAL with nodeId opens detached by default
      const openTrafficSpy = vi.spyOn(getBackendGateway(), 'openTrafficProfileWindow');
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'INTERNET_PROFILE_MODAL', nodeId: 'net-1' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(true);
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(true);
      expect(useFlowStore.getState().internetProfileTargetId).toBe('net-1');
      expect(openTrafficSpy).toHaveBeenCalled();
      openTrafficSpy.mockRestore();

      // 2. INTERNET_PROFILE_MODAL without nodeId reuses existing target id
      useFlowStore.setState({
        isInternetProfileModalOpen: false,
        isInternetProfileModalDetached: false,
        internetProfileTargetId: 'net-1',
      });
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'INTERNET_PROFILE_MODAL' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(true);
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(true);
      expect(useFlowStore.getState().internetProfileTargetId).toBe('net-1');

      // 3. KUBE_IAM
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'KUBE_IAM' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isKubeIamModalOpen).toBe(true);

      // 4. WORKER_BUDGET
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'WORKER_BUDGET' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isWorkerBudgetModalOpen).toBe(true);

      // 5. CONFIG_MAP_LIST
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'CONFIG_MAP_LIST' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().configMapModalTargetNode).toEqual({
        id: 'cluster-storage',
        label: 'Cluster ConfigMaps',
        initialViewMode: 'list',
      });

      // 6. SECRET_LIST
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'SECRET_LIST' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().secretModalTargetNode).toEqual({
        id: 'cluster-storage',
        label: 'Cluster Secrets',
        initialViewMode: 'list',
      });

      // 7. HPA_LIST
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'HPA_LIST' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().hpaModalTargetNode).toEqual({
        id: 'cluster-scaling',
        label: 'Cluster HPAs',
        initialViewMode: 'list',
      });

      // 8. RESOURCE_LIMIT_LIST
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'RESOURCE_LIMIT_LIST' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().resourceLimitModalTargetNode).toEqual({
        id: 'cluster-scaling',
        label: 'Cluster Resource Limits',
        initialViewMode: 'list',
      });

      // 9. Unknown modal or empty modalId (no crash, no-op)
      await act(async () => {
        channel.postMessage({ type: 'MODAL_REQUEST', modalId: 'UNKNOWN_MODAL' });
        channel.postMessage({ type: 'MODAL_REQUEST' });
        await new Promise((r) => setTimeout(r, 20));
      });

      channel.close();
      unmount();
    });

    it('ignores unknown message types or messages without type', async () => {
      setLocationSearch('');
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({} as any);
        channel.postMessage({ type: 'UNKNOWN_TYPE' } as any);
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().nodes).toHaveLength(0);
      expect(useFlowStore.getState().isKubeIamModalOpen).toBe(false);

      channel.close();
      unmount();
    });

    it('broadcasts settings selection to detached right window when right sidebar is detached', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        isRightSidebarDetached: true,
        configuringNodeId: null,
        configuringEdgeId: null,
      });

      const gw = getBackendGateway();
      const emitSpy = vi.spyOn(gw, 'emitEvent');

      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      let capturedStateUpdate: any = null;
      channel.onmessage = (e) => {
        if (e.data.type === 'STATE_UPDATE') {
          capturedStateUpdate = e.data.state;
        }
      };

      const { unmount } = renderHook(() => useSidebarSync());

      // 1. Changing configuringNodeId when isRightSidebarDetached is true
      await act(async () => {
        useFlowStore.setState({ configuringNodeId: 'node-abc' });
        await new Promise((r) => setTimeout(r, 30));
      });

      expect(emitSpy).toHaveBeenCalledWith('sidebar-settings-selected', 'node-abc', null);
      expect(capturedStateUpdate).toBeDefined();
      expect(capturedStateUpdate.configuringNodeId).toBe('node-abc');

      // 2. Unchanged selection state does not broadcast again
      emitSpy.mockClear();
      capturedStateUpdate = null;
      await act(async () => {
        useFlowStore.setState({ colorMode: 'light' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(emitSpy).not.toHaveBeenCalled();
      expect(capturedStateUpdate).toBeNull();

      // 3. Selection changes when isRightSidebarDetached is false should not broadcast
      useFlowStore.setState({ isRightSidebarDetached: false });
      emitSpy.mockClear();
      capturedStateUpdate = null;
      await act(async () => {
        useFlowStore.setState({ configuringEdgeId: 'edge-xyz' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(emitSpy).not.toHaveBeenCalled();
      expect(capturedStateUpdate).toBeNull();

      channel.close();
      unmount();
    });

    it('listens to backend gateway events (sidebar-detached-closed, open, modal-request, attach-request)', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        isSidebarDetached: true,
        isRightSidebarDetached: true,
      });

      const gw = getBackendGateway();
      const { unmount } = renderHook(() => useSidebarSync());

      await act(async () => {
        // sidebar-detached-closed
        gw.emitEvent('sidebar-detached-closed', 'left');
        gw.emitEvent('sidebar-detached-closed', 'right');
        gw.emitEvent('sidebar-detached-closed', 'unknown-side');
      });
      expect(useFlowStore.getState().isSidebarDetached).toBe(false);
      expect(useFlowStore.getState().isRightSidebarDetached).toBe(false);

      await act(async () => {
        // sidebar-detached-open
        gw.emitEvent('sidebar-detached-open', 'left');
        gw.emitEvent('sidebar-detached-open', 'right');
        gw.emitEvent('sidebar-detached-open', 'unknown-side');
      });
      expect(useFlowStore.getState().isSidebarDetached).toBe(true);
      expect(useFlowStore.getState().isRightSidebarDetached).toBe(true);

      await act(async () => {
        // sidebar-modal-request
        gw.emitEvent('sidebar-modal-request', 'KUBE_IAM');
        gw.emitEvent('sidebar-modal-request', '');
      });
      expect(useFlowStore.getState().isKubeIamModalOpen).toBe(true);

      await act(async () => {
        // sidebar-attach-request
        gw.emitEvent('sidebar-attach-request', 'left');
        gw.emitEvent('sidebar-attach-request', null);
      });
      expect(useFlowStore.getState().isSidebarDetached).toBe(false);

      unmount();
    });

    it('ignores ATTACH_SIDEBAR with an unknown side without touching the backend', async () => {
      setLocationSearch('');
      const gw = getBackendGateway();
      const closeSidebarSpy = vi.spyOn(gw, 'closeSidebarWindow');
      const sidebarDetachedSpy = vi.spyOn(useFlowStore.getState(), 'setSidebarDetached');
      const rightSidebarDetachedSpy = vi.spyOn(useFlowStore.getState(), 'setRightSidebarDetached');
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'ATTACH_SIDEBAR', side: 'unknown' as any });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(closeSidebarSpy).not.toHaveBeenCalled();
      expect(sidebarDetachedSpy).not.toHaveBeenCalled();
      expect(rightSidebarDetachedSpy).not.toHaveBeenCalled();
      expect(useFlowStore.getState().isSidebarDetached).toBe(false);
      expect(useFlowStore.getState().isSidebarVisible).toBe(true);

      await act(async () => {
        gw.emitEvent('sidebar-attach-request', 'unknown-side');
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(closeSidebarSpy).not.toHaveBeenCalled();

      channel.close();
      unmount();
    });

    it('handles traffic profile attach and close messages and backend events', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        internetProfileTargetId: 'net-1',
        isInternetProfileModalOpen: true,
        isInternetProfileModalDetached: true,
      });
      const gw = getBackendGateway();
      const closeWindowSpy = vi.spyOn(gw, 'closeTrafficProfileWindow');
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'ATTACH_INTERNET_PROFILE_MODAL' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(true);
      expect(useFlowStore.getState().internetProfileTargetId).toBe('net-1');
      expect(closeWindowSpy).toHaveBeenCalled();

      await act(async () => {
        channel.postMessage({ type: 'CLOSE_INTERNET_PROFILE_MODAL' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
      expect(useFlowStore.getState().internetProfileTargetId).toBeNull();
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);

      useFlowStore.setState({
        internetProfileTargetId: 'net-2',
        isInternetProfileModalOpen: true,
        isInternetProfileModalDetached: true,
      });
      await act(async () => {
        gw.emitEvent('traffic-profile-attach-request');
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(true);

      await act(async () => {
        gw.emitEvent('traffic-profile-close-request');
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
      expect(useFlowStore.getState().internetProfileTargetId).toBeNull();

      useFlowStore.setState({
        internetProfileTargetId: 'net-3',
        isInternetProfileModalOpen: true,
        isInternetProfileModalDetached: true,
      });
      await act(async () => {
        gw.emitEvent('traffic-profile-detached-closed');
      });
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
      expect(useFlowStore.getState().internetProfileTargetId).toBeNull();

      channel.close();
      unmount();
    });

    it('resets modal state when detached popup reports manual close over BroadcastChannel', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        internetProfileTargetId: 'net-manual',
        isInternetProfileModalOpen: true,
        isInternetProfileModalDetached: true,
      });
      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      await act(async () => {
        channel.postMessage({ type: 'TRAFFIC_PROFILE_DETACHED_CLOSED' });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
      expect(useFlowStore.getState().internetProfileTargetId).toBeNull();

      channel.close();
      unmount();
    });

    it('closes detached Traffic Profile and resets state when main window unloads', async () => {
      setLocationSearch('');
      useFlowStore.setState({
        internetProfileTargetId: 'net-unload',
        isInternetProfileModalOpen: true,
        isInternetProfileModalDetached: true,
      });
      const gw = getBackendGateway();
      const closeSpy = vi.spyOn(gw, 'closeTrafficProfileWindow');
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const messages: any[] = [];
      channel.onmessage = (e) => messages.push(e.data);

      const { unmount } = renderHook(() => useSidebarSync());

      await act(async () => {
        globalThis.dispatchEvent(new Event('pagehide'));
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(closeSpy).toHaveBeenCalled();
      expect(messages).toContainEqual({ type: 'CLOSE_TRAFFIC_PROFILE_WINDOW' });
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
      expect(useFlowStore.getState().internetProfileTargetId).toBeNull();

      channel.close();
      unmount();
    });
  });

  describe('Detached Window mode (mode is sidebar-left, sidebar-right, or traffic-profile)', () => {
    it('requests SYNC_STATE from main window on mount for sidebar-left', async () => {
      setLocationSearch('?mode=sidebar-left');
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const messages: any[] = [];
      channel.onmessage = (e) => messages.push(e.data);

      const { unmount } = renderHook(() => useSidebarSync());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(messages).toContainEqual({ type: 'SYNC_STATE', side: 'left' });

      channel.close();
      unmount();
    });

    it('requests SYNC_STATE from main window on mount for sidebar-right', async () => {
      setLocationSearch('?mode=sidebar-right');
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const messages: any[] = [];
      channel.onmessage = (e) => messages.push(e.data);

      const { unmount } = renderHook(() => useSidebarSync());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(messages).toContainEqual({ type: 'SYNC_STATE', side: 'right' });

      channel.close();
      unmount();
    });

    it('requests SYNC_STATE on mount and applies traffic profile state in traffic-profile mode', async () => {
      setLocationSearch('?mode=traffic-profile');
      useFlowStore.setState({
        internetProfileTargetId: null,
        isInternetProfileModalDetached: false,
        nodes: [],
        edges: [],
      });
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
      const messages: any[] = [];
      channel.onmessage = (e) => messages.push(e.data);

      const { unmount } = renderHook(() => useSidebarSync());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(messages).toContainEqual({ type: 'SYNC_STATE' });

      await act(async () => {
        channel.postMessage({
          type: 'STATE_UPDATE',
          state: {
            colorMode: 'light',
            internetProfileTargetId: 'net-42',
            isInternetProfileModalDetached: true,
            isSimulating: true,
            isPaused: false,
            simulationSpeed: 10,
            savedResourceLimits: [{ id: 'limit-1', name: 'small', cpu: '100m', memory: '128Mi' } as any],
            nodes: [{ id: 'net-42', type: 'Internet', data: {} } as any],
            edges: [],
          },
        });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().colorMode).toBe('light');
      expect(useFlowStore.getState().internetProfileTargetId).toBe('net-42');
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(true);
      expect(useFlowStore.getState().nodes).toHaveLength(1);
      expect(useFlowStore.getState().isSimulating).toBe(true);
      expect(useFlowStore.getState().isPaused).toBe(false);
      expect(useFlowStore.getState().simulationSpeed).toBe(10);
      expect(useFlowStore.getState().savedResourceLimits).toHaveLength(1);

      channel.close();
      unmount();
    });

    it('updates detached store when STATE_UPDATE message arrives', async () => {
      setLocationSearch('?mode=sidebar-right');
      useFlowStore.setState({
        colorMode: 'dark',
        configuringNodeId: null,
        configuringEdgeId: null,
      });

      const { unmount } = renderHook(() => useSidebarSync());
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      // 1. Full STATE_UPDATE
      await act(async () => {
        channel.postMessage({
          type: 'STATE_UPDATE',
          state: {
            colorMode: 'light',
            configuringNodeId: 'node-1',
            configuringEdgeId: 'edge-1',
            nodes: [{ id: 'node-1' } as any],
            edges: [{ id: 'edge-1' } as any],
          },
        });
        await new Promise((r) => setTimeout(r, 30));
      });

      expect(useFlowStore.getState().colorMode).toBe('light');
      expect(useFlowStore.getState().configuringNodeId).toBe('node-1');
      expect(useFlowStore.getState().configuringEdgeId).toBe('edge-1');
      expect(useFlowStore.getState().nodes).toHaveLength(1);
      expect(useFlowStore.getState().edges).toHaveLength(1);

      // 2. STATE_UPDATE with empty state or same colorMode
      await act(async () => {
        channel.postMessage({
          type: 'STATE_UPDATE',
          state: {
            colorMode: 'light', // same as current
          },
        });
        channel.postMessage({
          type: 'STATE_UPDATE',
        });
        await new Promise((r) => setTimeout(r, 20));
      });

      // 3. Non-STATE_UPDATE message is ignored in detached mode
      await act(async () => {
        channel.postMessage({
          type: 'SYNC_STATE',
        });
        await new Promise((r) => setTimeout(r, 20));
      });

      channel.close();
      unmount();
    });

    it('applies selecting changes reported by backend gateway sidebar-settings-selected event', async () => {
      setLocationSearch('?mode=sidebar-right');
      const { unmount } = renderHook(() => useSidebarSync());
      const gw = getBackendGateway();

      await act(async () => {
        gw.emitEvent('sidebar-settings-selected', 'selected-node-1', 'selected-edge-1');
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().configuringNodeId).toBe('selected-node-1');
      expect(useFlowStore.getState().configuringEdgeId).toBe('selected-edge-1');

      // With null values
      await act(async () => {
        gw.emitEvent('sidebar-settings-selected', null, null);
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(useFlowStore.getState().configuringNodeId).toBeNull();
      expect(useFlowStore.getState().configuringEdgeId).toBeNull();

      unmount();
    });

    it('ignores sidebar-modal-request and sidebar-attach-request when in detached mode', async () => {
      setLocationSearch('?mode=sidebar-left');
      const { unmount } = renderHook(() => useSidebarSync());
      const gw = getBackendGateway();

      await act(async () => {
        gw.emitEvent('sidebar-modal-request', 'KUBE_IAM');
        gw.emitEvent('sidebar-attach-request', 'left');
      });

      expect(useFlowStore.getState().isKubeIamModalOpen).toBe(false);

      unmount();
    });

    it('closes the detached traffic profile popup when main window requests it', async () => {
      setLocationSearch('?mode=traffic-profile');
      const closeSpy = vi.fn();
      const originalClose = (globalThis as any).close;
      (globalThis as any).close = closeSpy;
      const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);

      try {
        const { unmount } = renderHook(() => useSidebarSync());
        await act(async () => {
          channel.postMessage({ type: 'CLOSE_TRAFFIC_PROFILE_WINDOW' });
          await new Promise((r) => setTimeout(r, 20));
        });

        expect(closeSpy).toHaveBeenCalled();
        unmount();
      } finally {
        (globalThis as any).close = originalClose;
        channel.close();
      }
    });
  });
});
