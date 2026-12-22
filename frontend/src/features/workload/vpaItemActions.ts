/** Shared actions for the reusable VPA profile library. */

import { useFlowStore } from '@/store';
import { K8sVpaItem } from '@/types';
import { countVpaUsage, mergeEmbeddedVpaItems } from '@/features/workload/vpaItems';
import {
  persistVpaItem,
  removeVpaFromLocal,
  saveVpasToLocal,
} from '@/storage/vpaStorage';
import { createLibraryItemActions } from './libraryItemActions';

const vpaActions = createLibraryItemActions<K8sVpaItem>({
  label: 'VPA',
  idPrefix: 'vpa',
  attachmentKey: 'vpas',
  getLibrary: () => useFlowStore.getState().savedVpas || [],
  setLibrary: (items) => useFlowStore.getState().setSavedVpas(items),
  addOrUpdate: (item) => useFlowStore.getState().addOrUpdateSavedVpa(item),
  deleteItem: (id) => useFlowStore.getState().deleteSavedVpa(id),
  countUsage: countVpaUsage,
  mergeEmbedded: mergeEmbeddedVpaItems,
  persist: persistVpaItem,
  removeFromLocal: removeVpaFromLocal,
  saveAllToLocal: saveVpasToLocal,
});

/** Generates a collision-safe library item ID. */
export const createVpaItemId = vpaActions.createItemId;

/** Saves a VPA profile to the library and optionally attaches it to one node. */
export const saveVpaItem = vpaActions.saveItem;

/** Releases a node from a VPA profile. The shared library item is intentionally kept. */
export const detachVpaItem = vpaActions.detachItem;

/**
 * Registers reusable VPA profiles embedded in loaded/imported nodes into the global
 * library, so profiles created in one canvas can be attached in every other canvas.
 */
export const registerEmbeddedVpaItems = vpaActions.registerEmbeddedItems;

/** Deletes a library profile only when no node references it. */
export const deleteVpaLibraryItem = vpaActions.deleteLibraryItem;

/** Attaches an existing library profile to a node without duplicating its values. */
export const attachVpaLibraryItem = vpaActions.attachLibraryItem;

/** Copies a library profile so a node can diverge without editing every consumer. */
export const duplicateVpaLibraryItem = vpaActions.duplicateLibraryItem;
