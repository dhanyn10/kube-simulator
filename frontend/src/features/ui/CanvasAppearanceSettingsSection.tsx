import React from 'react';
import { RefreshCw } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { ColorPalette } from '@/features/ui/ColorPalette';

export interface CanvasAppearanceSettingsSectionProps {
  readonly colorMode: 'dark' | 'light';
  readonly canvasBgVariant: 'dots' | 'lines' | 'cross';
  readonly canvasBgColor: string;
  readonly canvasBgOpacity: number;
  readonly canvasGridSize?: number;
  readonly setCanvasBgVariant: (val: 'dots' | 'lines' | 'cross') => void;
  readonly setCanvasBgColor: (val: string) => void;
  readonly setCanvasBgOpacity: (val: number) => void;
  readonly setCanvasGridSize?: (val: number) => void;
  readonly resetCanvasBgColor: () => void;
}

/** Shared canvas appearance controls: background pattern, color, opacity, and grid snap size. */
export const CanvasAppearanceSettingsSection: React.FC<CanvasAppearanceSettingsSectionProps> = ({
  colorMode,
  canvasBgVariant,
  canvasBgColor,
  canvasBgOpacity,
  canvasGridSize,
  setCanvasBgVariant,
  setCanvasBgColor,
  setCanvasBgOpacity,
  setCanvasGridSize,
  resetCanvasBgColor,
}) => {
  const isDark = colorMode === 'dark';
  const activeBtnClass = 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/10 border-blue-600';
  const inactiveBtnClass = isDark
    ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-300'
    : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700';

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <span className="text-xs font-bold uppercase text-slate-400 tracking-wider block">Background Pattern</span>
        <div className="flex gap-3 max-w-md">
          <button
            type="button"
            onClick={() => setCanvasBgVariant('dots')}
            className={classNames(
              'flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition-all',
              canvasBgVariant === 'dots' ? activeBtnClass : inactiveBtnClass
            )}
          >
            Dots Pattern
          </button>
          <button
            type="button"
            onClick={() => setCanvasBgVariant('lines')}
            className={classNames(
              'flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition-all',
              canvasBgVariant === 'lines' ? activeBtnClass : inactiveBtnClass
            )}
          >
            Lines Grid
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between max-w-md">
          <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Grid / Dot Color</span>
          {canvasBgColor !== 'default' && (
            <button
              type="button"
              onClick={resetCanvasBgColor}
              className="text-xs font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RefreshCw size={12} /> Reset to Default
            </button>
          )}
        </div>
        <ColorPalette selectedColor={canvasBgColor} onSelect={setCanvasBgColor} className="max-w-md" />
      </div>

      <div className="space-y-2 max-w-md">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="canvas-opacity-input" className="font-bold uppercase text-slate-400 tracking-wider">
            Brightness / Opacity
          </label>
          <span className="font-extrabold text-blue-500">{Math.round(canvasBgOpacity * 100)}%</span>
        </div>
        <input
          id="canvas-opacity-input"
          type="range"
          min="0.1"
          max="1.0"
          step="0.05"
          value={canvasBgOpacity}
          onChange={(event) => setCanvasBgOpacity(Number.parseFloat(event.target.value))}
          className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
          aria-label="Canvas Opacity"
        />
      </div>

      {canvasGridSize !== undefined && setCanvasGridSize && (
        <div className="space-y-2 max-w-md">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="canvas-grid-size-input" className="font-bold uppercase text-slate-400 tracking-wider">
              Grid Snap Size
            </label>
            <span className="font-extrabold text-blue-500">{canvasGridSize}px</span>
          </div>
          <input
            id="canvas-grid-size-input"
            type="range"
            min="8"
            max="64"
            step="4"
            value={canvasGridSize}
            onChange={(event) => setCanvasGridSize(Number.parseFloat(event.target.value))}
            className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
            aria-label="Grid Snap Size"
          />
        </div>
      )}
    </div>
  );
};
