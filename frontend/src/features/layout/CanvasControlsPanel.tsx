import React from 'react';
import { Panel } from '@xyflow/react';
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
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import {
  CANVAS_CONTROL_DEFINITIONS,
  type CanvasControlId,
} from '@/features/ui/canvasControls';
import { useCanvasControlActions } from './useCanvasControlActions';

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
  const controlVisibility = useFlowStore((state) => state.canvasControlVisibility);
  const hasSelection = useFlowStore((state) => state.nodes.some((node) => node.selected));
  const controlActions = useCanvasControlActions();

  const isDark = colorMode === 'dark';
  const btnClass = classNames(
    'p-2 rounded-md transition-colors shadow-xl cursor-pointer',
    isDark
      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400'
      : 'bg-slate-200 hover:bg-slate-300 border border-slate-300 text-slate-600'
  );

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
                className={classNames(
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
