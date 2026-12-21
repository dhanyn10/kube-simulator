/** Shared actions for the reusable HPA profile library. */

import { useFlowStore } from '@/store';
import { K8sHpaItem } from '@/types';
import { countHpaUsage, mergeEmbeddedHpaItems } from '@/features/workload/hpaItems';
import {
  persistHpaItem,
  removeHpaFromLocal,
  saveHpasToLocal,
} from '@/storage/hpaStorage';
import { createLibraryItemActions } from './libraryItemActions';

const hpaActions = createLibraryItemActions<K8sHpaItem>({
  label: 'HPA',
  idPrefix: 'hpa',
  attachmentKey: 'hpas',
  getLibrary: () => useFlowStore.getState().savedHpas || [],
  setLibrary: (items) => useFlowStore.getState().setSavedHpas(items),
  addOrUpdate: (item) => useFlowStore.getState().addOrUpdateSavedHpa(item),
  deleteItem: (id) => useFlowStore.getState().deleteSavedHpa(id),
  countUsage: countHpaUsage,
  mergeEmbedded: mergeEmbeddedHpaItems,
  persist: persistHpaItem,
  removeFromLocal: removeHpaFromLocal,
  saveAllToLocal: saveHpasToLocal,
});

/** Generates a collision-safe library item ID. */
export const createHpaItemId = hpaActions.createItemId;

/** Saves an HPA profile to the library and optionally attaches it to one node. */
export const saveHpaItem = hpaActions.saveItem;

/** Releases a node from an HPA profile. The shared library item is intentionally kept. */
export const detachHpaItem = hpaActions.detachItem;

/**
 * Registers reusable HPA profiles embedded in loaded/imported nodes into the global
 * library, so profiles created in one canvas can be attached in every other canvas.
 */
export const registerEmbeddedHpaItems = hpaActions.registerEmbeddedItems;

/** Deletes a library profile only when no node references it. */
export const deleteHpaLibraryItem = hpaActions.deleteLibraryItem;

/** Attaches an existing library profile to a node without duplicating its values. */
export const attachHpaLibraryItem = hpaActions.attachLibraryItem;

/** Copies a library profile so a node can diverge without editing every consumer. */
export const duplicateHpaLibraryItem = hpaActions.duplicateLibraryItem;
