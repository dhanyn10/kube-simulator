import React from 'react';
import { Panel, useReactFlow } from '@xyflow/react';
import { Plus, Minus, Maximize, Minimize, LayoutGrid, Focus, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { useFitView } from '@/hooks/useFitView';
import { calculateFitViewport } from '@/lib/layoutGeometry';

/**
 * Floating canvas controls panel (top-left): zoom in/out, fit view, auto-layout,
 * focus selection, reset view, and autofocus toggle, styled with the app color mode.
 */
export const CanvasControlsPanel: React.FC = () => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isAutofocusEnabled = useFlowStore((state) => state.isAutofocusEnabled);
  const toggleAutofocus = useFlowStore((state) => state.toggleAutofocus);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const hasSelection = useFlowStore((state) => state.nodes.some((node) => node.selected));

  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const fitView = useFitView();

  const btnClass = cn(
    'p-2 rounded-md transition-colors shadow-xl cursor-pointer',
    colorMode === 'dark'
      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400'
      : 'bg-slate-200 hover:bg-slate-300 border border-slate-300 text-slate-600'
  );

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

  return (
    <Panel position="top-left" className="m-4 flex flex-col gap-2 relative">
      <button type="button" onClick={() => zoomIn()} className={btnClass} title="Zoom In">
        <Plus size={16} />
      </button>
      <button type="button" onClick={() => zoomOut()} className={btnClass} title="Zoom Out">
        <Minus size={16} />
      </button>
      <button type="button" onClick={() => fitView({ padding: 0.1, duration: 800 })} className={btnClass} title="Fit View">
        <Maximize size={16} />
      </button>
      <button
        type="button"
        onClick={handleAutoArrange}
        className={btnClass}
        title="Auto Arrange"
        data-testid="auto-layout-btn"
      >
        <LayoutGrid size={16} />
      </button>
      <button
        type="button"
        onClick={handleFocusSelection}
        disabled={!hasSelection}
        className={cn(btnClass, !hasSelection && 'opacity-40 cursor-not-allowed')}
        title="Focus Selection"
        data-testid="focus-selection-btn"
      >
        <Focus size={16} />
      </button>
      <button
        type="button"
        onClick={handleResetView}
        className={btnClass}
        title="Reset View"
        data-testid="reset-view-btn"
      >
        <RotateCcw size={16} />
      </button>
      <button
        type="button"
        onClick={() => toggleAutofocus()}
        className={cn(
          btnClass,
          isAutofocusEnabled &&
            (colorMode === 'dark' ? 'bg-blue-600/30 text-blue-400 border-blue-500/50' : 'bg-blue-100 text-blue-600 border-blue-300')
        )}
        title={isAutofocusEnabled ? 'Disable Autofocus' : 'Enable Autofocus'}
      >
        <Minimize size={16} />
      </button>
    </Panel>
  );
};
