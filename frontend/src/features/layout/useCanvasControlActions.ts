import { useReactFlow } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { useFitView } from '@/hooks/useFitView';
import { calculateFitViewport } from '@/features/canvas/layoutGeometry';
import type { CanvasControlId } from '@/features/ui/canvasControls';

/**
 * Builds the action handlers for each canvas control button
 * (zoom, fit view, auto-arrange, focus selection, reset, autofocus toggle).
 */
export const useCanvasControlActions = (): Record<CanvasControlId, () => void> => {
  const toggleAutofocus = useFlowStore((state) => state.toggleAutofocus);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const fitView = useFitView();

  const handleAutoArrange = () => {
    autoLayout('LR');
    const runFit = () => fitView({ padding: 0.1, duration: 800 });
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(runFit);
    } else {
      runFit();
    }
  };

  const handleFocusSelection = () => {
    const allNodes = useFlowStore.getState().nodes;
    const selectedNodes = allNodes.filter((node) => node.selected);
    if (selectedNodes.length === 0) return;

    const container = globalThis.document?.querySelector('.react-flow__renderer');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const viewport = calculateFitViewport(
      selectedNodes,
      rect.width,
      rect.height,
      { padding: 0.2, minZoom: 0.5, maxZoom: 1.2 },
      allNodes
    );
    if (viewport) {
      void setViewport(viewport, { duration: 800 });
    }
  };

  const handleResetView = () => {
    void setViewport({ x: 0, y: 0, zoom: 1 }, { duration: 300 });
  };

  return {
    'zoom-in': () => zoomIn(),
    'zoom-out': () => zoomOut(),
    'fit-view': () => fitView({ padding: 0.1, duration: 800 }),
    'auto-arrange': handleAutoArrange,
    'focus-selection': handleFocusSelection,
    'reset-view': handleResetView,
    autofocus: () => toggleAutofocus(),
  };
};
