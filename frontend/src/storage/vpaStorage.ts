import { K8sVpaItem } from '@/types';
import {
  saveResourcesToStorage,
  loadResourcesFromStorage,
  persistResourceItem,
  removeResourceFromStorage,
  ResourceStorageConfig,
} from '@/storage/resourceStorage';

/** Local storage key for the reusable VPA profile library. */
export const VPAS_STORAGE_KEY = 'kube_simulator_vpas';
/** Backend settings key for the reusable VPA profile library. */
export const VPAS_SETTING_KEY = 'kube_vpas_data';

const vpaStorageConfig: ResourceStorageConfig = {
  localStorageKey: VPAS_STORAGE_KEY,
  settingKey: VPAS_SETTING_KEY,
  logTag: 'VpaStorage',
};

/** Persists the whole VPA profile library. */
export const saveVpasToLocal = (items: K8sVpaItem[]): Promise<boolean> =>
  saveResourcesToStorage(vpaStorageConfig, items);

/** Loads the reusable VPA profile library from local or backend storage. */
export const loadVpasFromLocal = (): Promise<K8sVpaItem[]> =>
  loadResourcesFromStorage<K8sVpaItem>(vpaStorageConfig);

/** Merges one VPA profile into the persisted library. */
export const persistVpaItem = (item: K8sVpaItem): Promise<K8sVpaItem[]> =>
  persistResourceItem(vpaStorageConfig, item);

/** Removes a library VPA profile by ID or name. */
export const removeVpaFromLocal = (idOrName: string): Promise<K8sVpaItem[]> =>
  removeResourceFromStorage<K8sVpaItem>(vpaStorageConfig, idOrName);
