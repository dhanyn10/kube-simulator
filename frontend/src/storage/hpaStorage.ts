import { K8sHpaItem } from '@/types';
import {
  saveResourcesToStorage,
  loadResourcesFromStorage,
  persistResourceItem,
  removeResourceFromStorage,
  ResourceStorageConfig,
} from '@/storage/resourceStorage';

/** Local storage key for the reusable HPA profile library. */
export const HPAS_STORAGE_KEY = 'kube_simulator_hpas';
/** Backend settings key for the reusable HPA profile library. */
export const HPAS_SETTING_KEY = 'kube_hpas_data';

const hpaStorageConfig: ResourceStorageConfig = {
  localStorageKey: HPAS_STORAGE_KEY,
  settingKey: HPAS_SETTING_KEY,
  logTag: 'HpaStorage',
};

/** Persists the whole HPA profile library. */
export const saveHpasToLocal = (items: K8sHpaItem[]): Promise<boolean> =>
  saveResourcesToStorage(hpaStorageConfig, items);

/** Loads the reusable HPA profile library from local or backend storage. */
export const loadHpasFromLocal = (): Promise<K8sHpaItem[]> =>
  loadResourcesFromStorage<K8sHpaItem>(hpaStorageConfig);

/** Merges one HPA profile into the persisted library. */
export const persistHpaItem = (item: K8sHpaItem): Promise<K8sHpaItem[]> =>
  persistResourceItem(hpaStorageConfig, item);

/** Removes a library HPA profile by ID or name. */
export const removeHpaFromLocal = (idOrName: string): Promise<K8sHpaItem[]> =>
  removeResourceFromStorage<K8sHpaItem>(hpaStorageConfig, idOrName);
