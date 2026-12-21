import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

/**
 * Persists the current canvas resource layout into the active project, or opens
 * the project picker when there is no saved project yet.
 */
export const saveResourceLayout = async (
  currentProject: { id?: number; name?: string } | null,
  nodes: any[],
  edges: any[],
  onOpenProjects: () => void
): Promise<void> => {
  if (currentProject?.id !== undefined && currentProject.id !== -1) {
    const content = JSON.stringify({ nodes, edges });
    try {
      const success = await getBackendGateway().updateProject(currentProject.id, content);
      if (success) {
        useFlowStore.setState({ lastSavedSnapshot: content });
        useFlowStore.getState().addLog('info', `Resource architecture "${currentProject.name}" saved successfully.`, 'System');
      } else {
        useFlowStore.getState().addLog('error', `Failed to save resource architecture "${currentProject.name}".`, 'System');
        useFlowStore.getState().setLogModalOpen(true);
      }
    } catch (err: any) {
      const msg = err?.message || 'Unknown error occurred while saving';
      useFlowStore.getState().addLog('error', `Failed to save resource architecture: ${msg}`, 'System');
      useFlowStore.getState().setLogModalOpen(true);
    }
  } else {
    onOpenProjects();
  }
};
