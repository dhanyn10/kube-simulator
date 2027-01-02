import { K8sRoleItem } from '@/types';
import {
  saveResourcesToStorage,
  loadResourcesFromStorage,
  persistResourceItem,
  removeResourceFromStorage,
  ResourceStorageConfig,
} from '@/storage/resourceStorage';

/** Local storage key for the reusable Role profile library. */
export const ROLES_STORAGE_KEY = 'kube_simulator_roles';
/** Backend settings key for the reusable Role profile library. */
export const ROLES_SETTING_KEY = 'kube_roles_data';

const roleStorageConfig: ResourceStorageConfig = {
  localStorageKey: ROLES_STORAGE_KEY,
  settingKey: ROLES_SETTING_KEY,
  logTag: 'RoleStorage',
};

/** Persists the whole Role profile library. */
export const saveRolesToLocal = (items: K8sRoleItem[]): Promise<boolean> =>
  saveResourcesToStorage(roleStorageConfig, items);

/** Loads the reusable Role profile library from local or backend storage. */
export const loadRolesFromLocal = (): Promise<K8sRoleItem[]> =>
  loadResourcesFromStorage<K8sRoleItem>(roleStorageConfig);

/** Merges one Role profile into the persisted library. */
export const persistRoleItem = (item: K8sRoleItem): Promise<K8sRoleItem[]> =>
  persistResourceItem(roleStorageConfig, item);

/** Removes a library Role profile by ID or name. */
export const removeRoleFromLocal = (idOrName: string): Promise<K8sRoleItem[]> =>
  removeResourceFromStorage<K8sRoleItem>(roleStorageConfig, idOrName);
