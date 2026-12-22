/**
 * Restores autosave entries and saved projects into the flow store.
 */

import { useFlowStore } from '@/store';
import { setCurrentSessionAutosaveKey } from '@/store/useFlowStore';
import { mapProjectNodes, mapProjectEdges } from '@/features/layout/projectMapping';
import { hydrateNodes } from '@/store/nodeHelpers';
import { logger } from '@/features/logging/logger';
import type { IBackendGateway } from '@/gateway';
import { registerEmbeddedResourceLimitItems } from '@/features/workload/resourceLimitItemActions';
import { registerEmbeddedHpaItems } from '@/features/workload/hpaItemActions';
import type { RecentFileItem } from './fileBackstageTypes';

const scheduleFitView = (fitView: (opts?: any) => void): void => {
  const runFitView = () => fitView({ padding: 0.1, duration: 800 });
  if (typeof globalThis.requestAnimationFrame === 'function') {
    globalThis.requestAnimationFrame(runFitView);
    return;
  }
  setTimeout(runFitView, 0);
};

export const restoreAutosaveItem = async (
  gateway: IBackendGateway,
  item: RecentFileItem,
  onClose: () => void,
  fitView: (opts?: any) => void
): Promise<void> => {
  let content = await gateway.getSetting(item.name);
  if (!content) {
    content = await gateway.getSetting('auto_saved_profile_content');
  }
  if (!content) {
    logger.error(`[FileBackstage] Failed to restore recent autosave file: content empty for ${item.name}`);
    useFlowStore.getState().addLog('error', `Failed to restore autosaved session "${item.name}": Content is empty or missing.`, 'System');
    useFlowStore.getState().setLogModalOpen(true);
    return;
  }
  try {
    const data = JSON.parse(content);
    if (!data || typeof data !== 'object') {
      throw new Error('Corrupted autosave payload: root object expected');
    }
    const nodesWithStrings = mapProjectNodes(data.nodes || []);
    const edgesWithStrings = mapProjectEdges(data.edges || []);
    const hydratedNodes = hydrateNodes(nodesWithStrings, () => useFlowStore.getState());

    setCurrentSessionAutosaveKey(item.name);
    useFlowStore.setState({
      nodes: hydratedNodes,
      edges: edgesWithStrings,
      currentProject: null,
      lastActionId: `restore-save-${Date.now()}`,
      lastActionName: 'Restored Recent File',
    });
    registerEmbeddedResourceLimitItems(hydratedNodes);
    registerEmbeddedHpaItems(hydratedNodes);
    onClose();
    scheduleFitView(fitView);
  } catch (err: any) {
    logger.error('[FileBackstage] Failed to restore recent autosave file', err);
    const msg = err?.message || 'Corrupted data format';
    useFlowStore.getState().addLog('error', `Failed to restore autosaved session "${item.name}": ${msg}`, 'System');
    useFlowStore.getState().setLogModalOpen(true);
  }
};

export const restoreProjectItem = async (
  gateway: IBackendGateway,
  item: RecentFileItem,
  onClose: () => void,
  fitView: (opts?: any) => void
): Promise<void> => {
  const projectId = Number(item.id);
  const res = await gateway.loadProject(projectId);
  if (!res?.content) {
    logger.error(`[FileBackstage] Failed to load recent project ${item.id}: record not found or content empty`);
    useFlowStore.getState().addLog('error', `Failed to load project "${item.name}": Record not found or empty.`, 'System');
    useFlowStore.getState().setLogModalOpen(true);
    return;
  }
  try {
    const data = JSON.parse(res.content);
    if (!data || typeof data !== 'object') {
      throw new Error('Corrupted project payload: root object expected');
    }
    const nodesWithStrings = mapProjectNodes(data.nodes || []);
    const edgesWithStrings = mapProjectEdges(data.edges || []);
    const hydratedNodes = hydrateNodes(nodesWithStrings, () => useFlowStore.getState());

    useFlowStore.setState({
      nodes: hydratedNodes,
      edges: edgesWithStrings,
      currentProject: { id: projectId, name: item.name },
      lastSavedSnapshot: res.content,
      lastActionId: `load-recent-${Date.now()}`,
      lastActionName: 'Load Recent Project',
    });
    registerEmbeddedResourceLimitItems(hydratedNodes);
    registerEmbeddedHpaItems(hydratedNodes);
    onClose();
    scheduleFitView(fitView);
  } catch (err: any) {
    logger.error(`[FileBackstage] Failed to load recent project ${item.id}`, err);
    const msg = err?.message || 'Corrupted project data';
    useFlowStore.getState().addLog('error', `Failed to load project "${item.name}": ${msg}`, 'System');
    useFlowStore.getState().setLogModalOpen(true);
  }
};
