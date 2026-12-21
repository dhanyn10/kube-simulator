/** IAM, admin, update, and worker-budget state for the flow store. */

import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import { APP_VERSION } from '@/constants/config';
import { safeRandom } from '@/lib/utils';
import type { KubeIAMUser } from '@/types';
import { purgeUserFromNodes, renameUserInNodeRoles } from '@/store/handlers/uiHelpers';
import type { UiSlice } from '@/store/ui/uiSliceTypes';
import { saveSettingIfAvailable } from '@/store/ui/uiSliceShared';

type Picked = Pick<UiSlice,
  'activeIdentity'|'setActiveIdentity'|
  'isKubeIamModalOpen'|'setKubeIamModalOpen'|
  'iamUsers'|'addIamUser'|'updateIamUser'|'deleteIamUser'|
  'clusterWorkerCount'|'setClusterWorkerCount'|
  'isWorkerBudgetModalOpen'|'setWorkerBudgetModalOpen'|
  'appVersion'|'setAppVersion'|
  'simulatedUpdateInfo'|'setSimulatedUpdateInfo'|
  'simulatedCurrentVersion'|'setSimulatedCurrentVersion'|
  'isAdminAuthenticated'|'setIsAdminAuthenticated'|
  'isAwaitingAdminPassword'|'adminLoginAttempts'
>;

/** Creates IAM, admin, update, and worker-budget state. */
export const createUiIamSlice: StateCreator<FlowState, [], [], Picked> = (set) => ({
  activeIdentity: 'system:admin',
  setActiveIdentity: (identity) => { set({ activeIdentity: identity }); saveSettingIfAvailable('active_identity', identity); },
  isKubeIamModalOpen: false, setKubeIamModalOpen: (open) => set({ isKubeIamModalOpen: open }),
  iamUsers: [],
  addIamUser: (userData) => set((state) => {
    const newUser: KubeIAMUser = { ...userData, id: `user-${Date.now()}-${Math.floor(safeRandom() * 1000)}`, createdAt: Date.now() };
    const updatedUsers = [...state.iamUsers, newUser];
    saveSettingIfAvailable('kube_iam_users', JSON.stringify(updatedUsers));
    return { iamUsers: updatedUsers };
  }),
  updateIamUser: (id, updatedData) => set((state) => {
    const existingUser = state.iamUsers.find((u) => u.id === id);
    if (!existingUser) return {};
    const oldUsername = existingUser.username;
    const newUsername = updatedData.username ? updatedData.username.trim() : oldUsername;
    const updatedUsers = state.iamUsers.map((u) => (u.id === id ? { ...u, ...updatedData, username: newUsername } : u));
    saveSettingIfAvailable('kube_iam_users', JSON.stringify(updatedUsers));
    const updatedNodes = oldUsername !== newUsername ? state.nodes.map((node) => renameUserInNodeRoles(node, oldUsername, newUsername)) : state.nodes;
    return { iamUsers: updatedUsers, nodes: updatedNodes };
  }),
  deleteIamUser: (id) => set((state) => {
    const deletedUser = state.iamUsers.find((u) => u.id === id);
    const updatedUsers = state.iamUsers.filter((u) => u.id !== id);
    saveSettingIfAvailable('kube_iam_users', JSON.stringify(updatedUsers));
    return { iamUsers: updatedUsers, nodes: deletedUser ? purgeUserFromNodes(state.nodes, deletedUser.username) : state.nodes };
  }),
  clusterWorkerCount: 3,
  setClusterWorkerCount: (count) => { const validCount = Math.max(1, Math.min(100, Math.round(count) || 1)); set({ clusterWorkerCount: validCount }); saveSettingIfAvailable('cluster_worker_count', String(validCount)); },
  isWorkerBudgetModalOpen: false, setWorkerBudgetModalOpen: (open) => set({ isWorkerBudgetModalOpen: open }),
  appVersion: APP_VERSION, setAppVersion: (version) => set({ appVersion: version }),
  simulatedUpdateInfo: null, setSimulatedUpdateInfo: (info) => set({ simulatedUpdateInfo: info }),
  simulatedCurrentVersion: null, setSimulatedCurrentVersion: (version) => set({ simulatedCurrentVersion: version }),
  isAdminAuthenticated: false, setIsAdminAuthenticated: (isAdmin) => set({ isAdminAuthenticated: isAdmin }),
  isAwaitingAdminPassword: false, adminLoginAttempts: 0,
});
