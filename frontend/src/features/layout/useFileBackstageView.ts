import { useState, useEffect } from 'react';
import { useFlowStore } from '@/store';
import { useFitView } from '@/hooks/useFitView';
import { useSharedSettingsState } from '@/hooks/useSharedSettingsState';
import { getCurrentSessionAutosaveKey } from '@/store/useFlowStore';
import { getBackendGateway } from '@/gateway';
import { sanitizeNodesRuntimeState } from '@/domain/k8s/simulationRuntimeState';
import {
  BackstageTab,
  restoreRecentFile,
  deleteRecentFile,
  openRecentFileFolder,
} from './fileBackstageHelpers';
import { useRecentFilesState } from './useRecentFilesState';

interface UseFileBackstageViewParams {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

interface QuickSaveContext {
  content: string;
  onClose: () => void;
  loadRecentFiles: () => Promise<void>;
}

/**
 * Attempts to save the canvas into the currently open project record.
 *
 * @param ctx - Quick-save context with serialized content and callbacks.
 * @param currentProject - Active project reference, or null for unsaved canvases.
 * @param isAutosaveOn - When true, closes without writing to the project record.
 * @returns True when the existing project was handled, false to fall back to another save path.
 */
const tryUpdateExistingProject = async (
  ctx: QuickSaveContext,
  currentProject: { id: number; name: string } | null,
  isAutosaveOn: boolean
): Promise<boolean> => {
  if (!currentProject || currentProject.id === -1) {
    return false;
  }
  if (isAutosaveOn) {
    ctx.onClose();
    return true;
  }
  const success = await getBackendGateway().updateProject(currentProject.id, ctx.content);
  if (success) {
    useFlowStore.setState({ lastSavedSnapshot: ctx.content });
    await ctx.loadRecentFiles();
    ctx.onClose();
    return true;
  }
  return false;
};

/**
 * Creates a new project record with the current canvas content.
 *
 * @param ctx - Quick-save context with serialized content and callbacks.
 * @param saveName - Display name used when creating the project record.
 * @returns True when the backend returned a valid project id and the UI closed.
 */
const trySaveProjectRecord = async (
  ctx: QuickSaveContext,
  saveName: string
): Promise<boolean> => {
  const id = await getBackendGateway().saveProject(saveName, ctx.content);
  if (id !== undefined && id > 0) {
    useFlowStore.setState({
      currentProject: { id, name: saveName },
      lastSavedSnapshot: ctx.content,
    });
    await ctx.loadRecentFiles();
    ctx.onClose();
    return true;
  }
  return false;
};

/**
 * Persists the canvas into the autosave session slots.
 *
 * @param ctx - Quick-save context with serialized content and callbacks.
 * @param sessionKey - Current session autosave key.
 * @returns True when all autosave writes succeeded and the UI closed.
 */
const trySaveAutosaveSettings = async (
  ctx: QuickSaveContext,
  sessionKey: string
): Promise<boolean> => {
  const gw = getBackendGateway();
  const ok1 = await gw.saveSetting(sessionKey, ctx.content);
  const ok2 = await gw.saveSetting('auto_saved_profile_latest', sessionKey);
  const ok3 = await gw.saveSetting('auto_saved_profile_content', ctx.content);
  if (ok1 === false || ok2 === false || ok3 === false) {
    return false;
  }
  await ctx.loadRecentFiles();
  ctx.onClose();
  return true;
};

/**
 * Runs the quick-save fallback chain: existing project, custom project record,
 * autosave settings, then a final project record write.
 *
 * @param ctx - Quick-save context with serialized content and callbacks.
 * @param currentProject - Active project reference, or null for unsaved canvases.
 * @param newProjectName - Requested project name from the backstage input.
 * @param isAutosaveOn - Whether autosave handling is enabled.
 */
const executeQuickSave = async (
  ctx: QuickSaveContext,
  currentProject: { id: number; name: string } | null,
  newProjectName: string,
  isAutosaveOn: boolean
): Promise<void> => {
  if (await tryUpdateExistingProject(ctx, currentProject, isAutosaveOn)) {
    return;
  }

  const trimmedName = newProjectName.trim();
  const currentSessionKey = getCurrentSessionAutosaveKey();
  const isCustomProjectName = Boolean(trimmedName && trimmedName !== currentSessionKey);

  if (isCustomProjectName && (await trySaveProjectRecord(ctx, trimmedName))) {
    return;
  }

  if (isAutosaveOn && (await trySaveAutosaveSettings(ctx, currentSessionKey))) {
    return;
  }

  const saveName = trimmedName || currentSessionKey;
  await trySaveProjectRecord(ctx, saveName);
};

/**
 * View-model for the File backstage screen: project settings, canvas background
 * settings, the recent-file list, and quick-save/restore actions.
 *
 * @param params - View state: `isOpen` and the `onClose` callback.
 * @returns Theme/toggle/sidebar/canvas state and setters, the active tab and
 * settings-expanded state, the recent-file list with context-menu state, and
 * the save/restore/delete/open handlers for the table actions.
 * @remarks Registers a window `Escape` listener while open and seeds the project
 * name from the current project or the current autosave session key.
 */
export function useFileBackstageView({ isOpen, onClose }: UseFileBackstageViewParams) {
  const fitView = useFitView();
  const colorMode = useFlowStore((state) => state.colorMode);
  const toggleColorMode = useFlowStore((state) => state.toggleColorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const currentProject = useFlowStore((state) => state.currentProject);

  const sharedSettings = useSharedSettingsState();
  const isAutosaveEnabled = useFlowStore((state) => state.isAutosaveEnabled);
  const toggleAutosave = useFlowStore((state) => state.toggleAutosave);

  const [activeTab, setActiveTab] = useState<BackstageTab>('home');
  const [isSettingsExpanded, setIsSettingsExpanded] = useState<boolean>(true);

  const [newProjectName, setNewProjectName] = useState('');

  const {
    recentFiles,
    isLoading,
    contextMenu,
    setContextMenu,
    contextMenuRef,
    loadRecentFiles,
    handleRowContextMenu,
  } = useRecentFilesState(isOpen);

  const isCanvasEmpty = nodes.length === 0;

  useEffect(() => {
    if (!isOpen) return;

    const currentKey = getCurrentSessionAutosaveKey();
    if (currentProject) {
      setNewProjectName(currentProject.name);
    } else {
      setNewProjectName(currentKey);
    }
  }, [isOpen, currentProject]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isOpen && event.key === 'Escape') {
        onClose();
      }
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  /**
   * Serializes the current canvas and runs the quick-save flow.
   */
  const handleQuickSaveCurrent = async () => {
    const isAutosaveOn = useFlowStore.getState().isAutosaveEnabled;
    const content = JSON.stringify({
      nodes: sanitizeNodesRuntimeState(nodes),
      edges,
      timestamp: Date.now(),
    });

    await executeQuickSave(
      { content, onClose, loadRecentFiles },
      currentProject,
      newProjectName,
      isAutosaveOn
    );
  };

  /**
   * Restores a recent project file into the canvas and fits the view.
   *
   * @param item - Recent-file entry selected by the user.
   */
  const handleRestore = async (item: Parameters<typeof restoreRecentFile>[0]) => {
    await restoreRecentFile(item, onClose, fitView);
  };

  /**
   * Deletes a recent-file entry and reloads the recent-file list.
   *
   * @param item - Recent-file entry selected by the user.
   */
  const handleDeleteFile = async (item: Parameters<typeof deleteRecentFile>[0]) => {
    await deleteRecentFile(item, loadRecentFiles);
  };

  /**
   * Opens the folder containing a recent project file.
   *
   * @param item - Recent-file entry selected by the user.
   */
  const handleOpenFolder = async (item: Parameters<typeof openRecentFileFolder>[0]) => {
    await openRecentFileFolder(item);
  };

  return {
    ...sharedSettings,
    colorMode,
    toggleColorMode,
    isAutosaveEnabled,
    toggleAutosave,
    activeTab,
    setActiveTab,
    isSettingsExpanded,
    setIsSettingsExpanded,
    newProjectName,
    setNewProjectName,
    recentFiles,
    isLoading,
    contextMenu,
    setContextMenu,
    contextMenuRef,
    isCanvasEmpty,
    currentProject,
    handleRowContextMenu,
    handleQuickSaveCurrent,
    handleRestore,
    handleDeleteFile,
    handleOpenFolder,
  };
}
