import React from 'react';
import { classNames } from '@/lib/utils';
import { CANVAS_CONTROL_DEFINITIONS } from '@/features/ui/canvasControls';

export interface CanvasControlsSettingsSectionProps {
  readonly colorMode: 'dark' | 'light';
  readonly title?: string;
  readonly canvasControlVisibility: Record<string, boolean>;
  readonly setCanvasControlVisible: (id: string, visible: boolean) => void;
  readonly resetCanvasControlsVisibility: () => void;
}

/** Shared canvas toolbar visibility checklist used by modal Utilities and backstage settings. */
export const CanvasControlsSettingsSection: React.FC<CanvasControlsSettingsSectionProps> = ({
  colorMode,
  title = 'Canvas Controls',
  canvasControlVisibility,
  setCanvasControlVisible,
  resetCanvasControlsVisibility,
}) => {
  const isDark = colorMode === 'dark';
  const labelClass = isDark
    ? 'flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none bg-slate-900 border-slate-800 hover:bg-slate-800/60'
    : 'flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none bg-white border-slate-200 hover:bg-slate-50';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">{title}</span>
        <button
          type="button"
          onClick={() => resetCanvasControlsVisibility()}
          className="text-xs font-bold text-blue-500 hover:text-blue-400"
        >
          Reset Controls
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {CANVAS_CONTROL_DEFINITIONS.map((definition) => (
          <label
            key={definition.id}
            htmlFor={`canvas-control-toggle-${definition.id}`}
            className={classNames(labelClass)}
          >
            <span className="text-sm font-medium">{definition.title}</span>
            <input
              id={`canvas-control-toggle-${definition.id}`}
              type="checkbox"
              aria-label={`Show ${definition.title}`}
              checked={canvasControlVisibility?.[definition.id] !== false}
              onChange={(event) => setCanvasControlVisible(definition.id, event.target.checked)}
              className="settings-checkbox"
            />
          </label>
        ))}
      </div>
    </div>
  );
};
