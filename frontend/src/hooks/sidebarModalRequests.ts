import { useFlowStore } from '@/store';
import type { BackendGateway } from './sidebarStateSync';

/** Opens the modal requested by a detached sidebar window. */
export const openModalRequest = (
  modalId: string,
  nodeId: string | null = null,
  gw?: BackendGateway,
) => {
  const store = useFlowStore.getState();
  if (modalId === 'INTERNET_PROFILE_MODAL') {
    if (nodeId) store.setInternetProfileTargetId(nodeId);
    store.setInternetProfileModalOpen(true);
    if (!gw) {
      store.setInternetProfileModalDetached(false);
      return;
    }
    store.setInternetProfileModalDetached(true);
    const restoreAttached = () => {
      useFlowStore.getState().setInternetProfileModalDetached(false);
    };
    void gw.openTrafficProfileWindow().then((opened) => {
      if (!opened) restoreAttached();
    }).catch(restoreAttached);
  } else if (modalId === 'KUBE_IAM') {
    store.setKubeIamModalOpen(true);
  } else if (modalId === 'WORKER_BUDGET') {
    store.setWorkerBudgetModalOpen(true);
  } else if (modalId === 'CONFIG_MAP_LIST') {
    store.setConfigMapModalTargetNode({ id: 'cluster-storage', label: 'Cluster ConfigMaps', initialViewMode: 'list' });
  } else if (modalId === 'SECRET_LIST') {
    store.setSecretModalTargetNode({ id: 'cluster-storage', label: 'Cluster Secrets', initialViewMode: 'list' });
  } else if (modalId === 'HPA_LIST') {
    store.setHpaModalTargetNode({ id: 'cluster-scaling', label: 'Cluster HPAs', initialViewMode: 'list' });
  } else if (modalId === 'VPA_LIST') {
    store.setVpaModalTargetNode({ id: 'cluster-scaling', label: 'Cluster VPAs', initialViewMode: 'list' });
  } else if (modalId === 'RESOURCE_LIMIT_LIST') {
    store.setResourceLimitModalTargetNode({ id: 'cluster-scaling', label: 'Cluster Resource Limits', initialViewMode: 'list' });
  } else if (modalId === 'ROLE_LIST') {
    store.setRoleModalTargetNode({ id: 'cluster-rbac', label: 'Cluster Roles', initialViewMode: 'list' });
  }
};
