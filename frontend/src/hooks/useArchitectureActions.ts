import { flushAutosave, useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

/** Provides save and new-architecture actions backed by the gateway/store. */
export function useArchitectureActions(setIsSaveModalOpen: (open: boolean) => void) {
  const handleSave = async () => {
    flushAutosave();
    const { currentProject, nodes: currentNodes, edges: currentEdges, addLog } = useFlowStore.getState();
    if (currentProject && currentProject.id !== -1) {
      const content = JSON.stringify({ nodes: currentNodes, edges: currentEdges });
      const success = await getBackendGateway().updateProject(currentProject.id, content);
      if (success) {
        useFlowStore.setState({ lastSavedSnapshot: content });
        addLog('info', `Architecture "${currentProject.name}" saved successfully.`, 'System');
        return;
      }
    }
    setIsSaveModalOpen(true);
  };

  const handleNewArchitecture = () => {
    const { nodes: currentNodes, setNodes, setEdges } = useFlowStore.getState();
    if (currentNodes.length > 0) {
      const confirmNew = globalThis.confirm(
        'Create a new architecture? Any unsaved changes on the current canvas will be cleared.'
      );
      if (!confirmNew) return;
    }
    setNodes([]);
    setEdges([]);
    useFlowStore.setState({ currentProject: null, lastSavedSnapshot: '' });
  };

  return { handleSave, handleNewArchitecture };
}
