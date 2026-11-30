import { K8sResourceLimitItem } from '@/types';
import {
  saveResourcesToStorage,
  loadResourcesFromStorage,
  persistResourceItem,
  removeResourceFromStorage,
  ResourceStorageConfig,
} from '@/storage/resourceStorage';

/** Local storage key for the reusable resource limit library. */
export const RESOURCE_LIMITS_STORAGE_KEY = 'kube_simulator_resource_limits';
/** Backend settings key for the reusable resource limit library. */
export const RESOURCE_LIMITS_SETTING_KEY = 'kube_resource_limits_data';

const resourceLimitStorageConfig: ResourceStorageConfig = {
  localStorageKey: RESOURCE_LIMITS_STORAGE_KEY,
  settingKey: RESOURCE_LIMITS_SETTING_KEY,
  logTag: 'ResourceLimitStorage',
};

/** Persists the whole resource limit library. */
export const saveResourceLimitsToLocal = (items: K8sResourceLimitItem[]): Promise<boolean> =>
  saveResourcesToStorage(resourceLimitStorageConfig, items);

/** Loads the reusable resource limit library from local or backend storage. */
export const loadResourceLimitsFromLocal = (): Promise<K8sResourceLimitItem[]> =>
  loadResourcesFromStorage<K8sResourceLimitItem>(resourceLimitStorageConfig);

/** Merges one item into the persisted library. */
export const persistResourceLimitItem = (item: K8sResourceLimitItem): Promise<K8sResourceLimitItem[]> =>
  persistResourceItem(resourceLimitStorageConfig, item);

/** Removes a library item by ID or name. */
export const removeResourceLimitFromLocal = (idOrName: string): Promise<K8sResourceLimitItem[]> =>
  removeResourceFromStorage<K8sResourceLimitItem>(resourceLimitStorageConfig, idOrName);
