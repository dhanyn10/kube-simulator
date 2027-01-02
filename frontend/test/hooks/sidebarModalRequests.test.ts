import { describe, it, expect, vi, beforeEach } from 'vitest';
import { openModalRequest } from '@/hooks/sidebarModalRequests';
import { useFlowStore } from '@/store';

const makeGateway = (openTrafficProfileWindow: () => Promise<boolean>) =>
  ({ openTrafficProfileWindow } as any);

describe('openModalRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      internetProfileTargetId: null,
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      isKubeIamModalOpen: false,
      isWorkerBudgetModalOpen: false,
      configMapModalTargetNode: null,
      secretModalTargetNode: null,
      hpaModalTargetNode: null,
      vpaModalTargetNode: null,
      resourceLimitModalTargetNode: null,
    });
  });

  it('opens the internet profile modal in attached mode when no gateway is given', () => {
    openModalRequest('INTERNET_PROFILE_MODAL', 'node-1');

    const state = useFlowStore.getState();
    expect(state.internetProfileTargetId).toBe('node-1');
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.isInternetProfileModalDetached).toBe(false);
  });

  it('keeps the internet profile modal detached when the gateway opens the window', async () => {
    const openTrafficProfileWindow = vi.fn().mockResolvedValue(true);
    const gw = makeGateway(openTrafficProfileWindow);
    openModalRequest('INTERNET_PROFILE_MODAL', null, gw);

    const state = useFlowStore.getState();
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.isInternetProfileModalDetached).toBe(true);
    expect(openTrafficProfileWindow).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(true);
  });

  it('restores attached mode when the gateway reports the window was not opened', async () => {
    const gw = makeGateway(vi.fn().mockResolvedValue(false));
    openModalRequest('INTERNET_PROFILE_MODAL', null, gw);
    await Promise.resolve();
    await Promise.resolve();

    expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
  });

  it('restores attached mode when the gateway rejects', async () => {
    const gw = makeGateway(vi.fn().mockRejectedValue(new Error('window failed')));
    openModalRequest('INTERNET_PROFILE_MODAL', null, gw);
    await Promise.resolve();
    await Promise.resolve();

    expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
  });

  it('opens every other supported modal target', () => {
    openModalRequest('KUBE_IAM');
    expect(useFlowStore.getState().isKubeIamModalOpen).toBe(true);

    openModalRequest('WORKER_BUDGET');
    expect(useFlowStore.getState().isWorkerBudgetModalOpen).toBe(true);

    openModalRequest('CONFIG_MAP_LIST');
    expect(useFlowStore.getState().configMapModalTargetNode).toMatchObject({
      id: 'cluster-storage',
      initialViewMode: 'list',
    });

    openModalRequest('SECRET_LIST');
    expect(useFlowStore.getState().secretModalTargetNode).toMatchObject({
      id: 'cluster-storage',
      initialViewMode: 'list',
    });

    openModalRequest('HPA_LIST');
    expect(useFlowStore.getState().hpaModalTargetNode).toMatchObject({
      id: 'cluster-scaling',
      initialViewMode: 'list',
    });

    openModalRequest('VPA_LIST');
    expect(useFlowStore.getState().vpaModalTargetNode).toMatchObject({
      id: 'cluster-scaling',
      initialViewMode: 'list',
    });

    openModalRequest('RESOURCE_LIMIT_LIST');
    expect(useFlowStore.getState().resourceLimitModalTargetNode).toMatchObject({
      id: 'cluster-scaling',
      initialViewMode: 'list',
    });

    openModalRequest('ROLE_LIST');
    expect(useFlowStore.getState().roleModalTargetNode).toMatchObject({
      id: 'cluster-rbac',
      initialViewMode: 'list',
    });
  });

  it('ignores unknown modal ids', () => {
    expect(() => openModalRequest('UNKNOWN_MODAL')).not.toThrow();
  });
});
