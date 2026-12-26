import { useEffect } from 'react';
import { useFlowStore } from '@/store';

const isEditableElement = (activeEl: HTMLElement | null): boolean => {
  if (!activeEl) return false;
  return (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable ||
    Boolean(activeEl.closest('.modal-overlay'))
  );
};

/** Deletes selected or configured nodes on the Delete key unless typing in a field or modal. */
export function useDeleteKeyHandler() {
  useEffect(() => {
    const handleDeleteKey = (event: KeyboardEvent) => {
      if (event.key !== 'Delete') return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (isEditableElement(activeEl)) return;
      const { nodes: currentNodes, configuringNodeId, deleteNodes: removeNodes } = useFlowStore.getState();
      let targetNodes = currentNodes.filter((n) => n.selected);
      if (targetNodes.length === 0 && configuringNodeId) {
        const activeNode = currentNodes.find((n) => n.id === configuringNodeId);
        if (activeNode) targetNodes = [activeNode];
      }
      if (targetNodes.length > 0) {
        event.preventDefault();
        removeNodes(targetNodes);
      }
    };
    globalThis.addEventListener('keydown', handleDeleteKey, true);
    return () => globalThis.removeEventListener('keydown', handleDeleteKey, true);
  }, []);
}
