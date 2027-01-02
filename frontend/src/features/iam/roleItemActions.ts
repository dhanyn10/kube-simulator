/** Shared actions for the reusable Role profile library. */

import { useFlowStore } from '@/store';
import { K8sRoleItem } from '@/types';
import { countRoleUsage, mergeEmbeddedRoleItems } from '@/domain/k8s/roleItems';
import {
  persistRoleItem,
  removeRoleFromLocal,
  saveRolesToLocal,
} from '@/storage/roleStorage';
import { createLibraryItemActions } from '@/features/workload/libraryItemActions';

const roleActions = createLibraryItemActions<K8sRoleItem>({
  label: 'Role',
  idPrefix: 'role',
  attachmentKey: 'roles',
  getLibrary: () => useFlowStore.getState().savedRoles || [],
  setLibrary: (items) => useFlowStore.getState().setSavedRoles(items),
  addOrUpdate: (item) => useFlowStore.getState().addOrUpdateSavedRole(item),
  deleteItem: (id) => useFlowStore.getState().deleteSavedRole(id),
  countUsage: countRoleUsage,
  mergeEmbedded: mergeEmbeddedRoleItems,
  persist: persistRoleItem,
  removeFromLocal: removeRoleFromLocal,
  saveAllToLocal: saveRolesToLocal,
});

/** Generates a collision-safe library item ID. */
export const createRoleItemId = roleActions.createItemId;

/** Saves a Role profile to the library and optionally attaches it to one node. */
export const saveRoleItem = roleActions.saveItem;

/** Releases a node from a Role profile. The shared library item is intentionally kept. */
export const detachRoleItem = roleActions.detachItem;

/** Registers reusable Role profiles embedded in loaded/imported nodes into the global library. */
export const registerEmbeddedRoleItems = roleActions.registerEmbeddedItems;

/** Deletes a library Role profile only when no node references it. */
export const deleteRoleLibraryItem = roleActions.deleteLibraryItem;

/** Attaches an existing library Role profile to a node without duplicating its values. */
export const attachRoleLibraryItem = roleActions.attachLibraryItem;

/** Copies a library Role profile so a node can diverge without editing every consumer. */
export const duplicateRoleLibraryItem = roleActions.duplicateLibraryItem;
