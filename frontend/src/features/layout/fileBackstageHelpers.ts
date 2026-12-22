import { getBackendGateway } from '@/gateway';
import type { RecentFileItem } from './fileBackstageTypes';
import { isBackendAvailable, loadRecentFileItems } from './fileBackstageGateway';
import { restoreAutosaveItem, restoreProjectItem } from './fileBackstageRestore';

export type { BackstageTab, RecentFileItem } from './fileBackstageTypes';
export { formatDateModified, parseNodesFromContent } from './fileBackstageFormatting';
export * from './fileBackstageStyleHelpers';

/**
 * Load recent projects and auto-saved profiles from Wails backend
 */
export const fetchRecentFiles = (): Promise<RecentFileItem[]> => {
  const gateway = getBackendGateway();
  if (!isBackendAvailable(gateway)) return Promise.resolve([]);
  return Promise.resolve(loadRecentFileItems(gateway));
};

/**
 * Execute delete operation for selected recent file item
 */
export const deleteRecentFile = async (
  item: RecentFileItem,
  reloadFiles: () => Promise<void>
): Promise<void> => {
  const gateway = getBackendGateway();
  if (!isBackendAvailable(gateway)) return;

  if (item.isAutosave) {
    await gateway.saveSetting(item.name, '');
    const latest = await gateway.getSetting('auto_saved_profile_latest');
    if (latest === item.name) {
      await gateway.saveSetting('auto_saved_profile_latest', '');
      await gateway.saveSetting('auto_saved_profile_content', '');
    }
  } else if (typeof item.id === 'number') {
    await gateway.deleteProject(item.id);
  }
  await reloadFiles();
};

/**
 * Execute cleanup of all autosave files and settings
 */
export const clearAllAutosaves = async (
  reloadFiles: () => Promise<void>
): Promise<void> => {
  const gateway = getBackendGateway();
  if (!isBackendAvailable(gateway)) return;

  await gateway.clearAllAutosaves();
  await reloadFiles();
};

/**
 * Execute open folder operation in OS file explorer for selected recent file item
 */
export const openRecentFileFolder = async (item: RecentFileItem): Promise<void> => {
  const gateway = getBackendGateway();
  if (!isBackendAvailable(gateway)) return;
  await gateway.openFileFolder(item.location || item.fullPath);
};

/**
 * Restores a recent file entry into the canvas.
 *
 * @param item - Recent file or autosave entry selected by the user.
 * @param onClose - Callback closing the backstage view after a successful restore.
 * @param fitView - React Flow `fitView` helper invoked after the nodes are applied.
 * @returns Promise that resolves once the restore attempt has finished.
 * @remarks Does nothing when the backend is unavailable. Autosave entries and
 * numeric project IDs are handled separately; failures are logged and shown in
 * the log modal instead of being thrown.
 */
export const restoreRecentFile = async (
  item: RecentFileItem,
  onClose: () => void,
  fitView: (opts?: any) => void
): Promise<void> => {
  const gateway = getBackendGateway();
  if (!isBackendAvailable(gateway)) return;

  if (item.isAutosave) {
    await restoreAutosaveItem(gateway, item, onClose, fitView);
    return;
  }
  if (typeof item.id === 'number') {
    await restoreProjectItem(gateway, item, onClose, fitView);
  }
};
