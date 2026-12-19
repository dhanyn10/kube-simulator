import React from 'react';
import { Panel, useReactFlow } from '@xyflow/react';
import {
  Plus,
  Minus,
  Maximize,
  Minimize,
  LayoutGrid,
  Focus,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { useFitView } from '@/hooks/useFitView';
import { calculateFitViewport } from '@/lib/layoutGeometry';
import {
  CANVAS_CONTROL_DEFINITIONS,
  type CanvasControlId,
} from '@/lib/canvasControls';

const CONTROL_ICONS: Record<CanvasControlId, LucideIcon> = {
  'zoom-in': Plus,
  'zoom-out': Minus,
  'fit-view': Maximize,
  'auto-arrange': LayoutGrid,
  'focus-selection': Focus,
  'reset-view': RotateCcw,
  autofocus: Minimize,
};

/**
 * Floating canvas controls panel (top-left): configurable toolbar buttons.
 * Visibility is managed from Application Settings > Utilities.
 */
export const CanvasControlsPanel: React.FC = () => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isAutofocusEnabled = useFlowStore((state) => state.isAutofocusEnabled);
  const toggleAutofocus = useFlowStore((state) => state.toggleAutofocus);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const controlVisibility = useFlowStore((state) => state.canvasControlVisibility);
  const hasSelection = useFlowStore((state) => state.nodes.some((node) => node.selected));

  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const fitView = useFitView();

  const isDark = colorMode === 'dark';
  const btnClass = cn(
    'p-2 rounded-md transition-colors shadow-xl cursor-pointer',
    isDark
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

  const controlActions: Record<CanvasControlId, () => void> = {
    'zoom-in': () => zoomIn(),
    'zoom-out': () => zoomOut(),
    'fit-view': () => fitView({ padding: 0.1, duration: 800 }),
    'auto-arrange': handleAutoArrange,
    'focus-selection': handleFocusSelection,
    'reset-view': handleResetView,
    autofocus: () => toggleAutofocus(),
  };

  const visibleControls = CANVAS_CONTROL_DEFINITIONS.filter(
    (definition) => controlVisibility?.[definition.id] !== false
  );

  return (
    <Panel position="top-left" className="m-4 flex flex-col gap-2 relative">
      {visibleControls.length > 0 && (
        <div className="flex flex-col gap-2">
          {visibleControls.map((definition) => {
            const Icon = CONTROL_ICONS[definition.id];
            const isAutofocusControl = definition.id === 'autofocus';
            const isDisabled = definition.id === 'focus-selection' && !hasSelection;
            let title = definition.title;
            if (isAutofocusControl) {
              title = isAutofocusEnabled ? 'Disable Autofocus' : 'Enable Autofocus';
            }

            return (
              <button
                key={definition.id}
                type="button"
                onClick={controlActions[definition.id]}
                disabled={isDisabled}
                className={cn(
                  btnClass,
                  isDisabled && 'opacity-40 cursor-not-allowed',
                  isAutofocusControl &&
                    isAutofocusEnabled &&
                    (isDark
                      ? 'bg-blue-600/30 text-blue-400 border-blue-500/50'
                      : 'bg-blue-100 text-blue-600 border-blue-300')
                )}
                title={title}
                data-testid={definition.testId}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
};
