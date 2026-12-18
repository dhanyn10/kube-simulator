import React from 'react';
import { Eye, Grid, RefreshCw } from 'lucide-react';
import { ColorPalette } from '@/components/UI/ColorPalette';
import { BackstageTab } from '@/activities/layout/fileBackstageHelpers';
import {
  getPatternButtonClass,
  getSettingLabelClass,
  formatOpacityPercentage,
} from '@/activities/layout/backstageSettingsHelpers';
import { CANVAS_CONTROL_DEFINITIONS } from '@/lib/canvasControls';

export interface BackstageSettingsTabProps {
  readonly activeTab: BackstageTab;
  readonly colorMode: 'dark' | 'light';
  readonly isSidebarVisible: boolean;
  readonly isRightSidebarVisible: boolean;
  readonly isMonitoringOpen: boolean;
  readonly isAutofocusEnabled: boolean;
  readonly isTerminalAutoOpenOnPlay?: boolean;
  readonly canvasBgVariant: 'dots' | 'lines' | 'cross';
  readonly canvasBgColor: string;
  readonly canvasBgOpacity: number;
  readonly canvasGridSize?: number;
  readonly canvasControlVisibility?: Record<string, boolean>;
  readonly setSidebarVisible: (val: boolean) => void;
  readonly setRightSidebarVisible: (val: boolean) => void;
  readonly setMonitoringOpen: (val: boolean) => void;
  readonly toggleAutofocus: () => void;
  readonly toggleTerminalAutoOpenOnPlay?: () => void;
  readonly setCanvasBgVariant: (val: 'dots' | 'lines' | 'cross') => void;
  readonly setCanvasBgColor: (val: string) => void;
  readonly setCanvasBgOpacity: (val: number) => void;
  readonly setCanvasGridSize?: (val: number) => void;
  readonly setCanvasControlVisible?: (id: string, visible: boolean) => void;
  readonly resetCanvasControlsVisibility?: () => void;
}

/**
 * Settings tab content for View & Layout and Canvas Grid options.
 */
export const BackstageSettingsTab: React.FC<BackstageSettingsTabProps> = ({
  activeTab,
  colorMode,
  isSidebarVisible,
  isRightSidebarVisible,
  isMonitoringOpen,
  isAutofocusEnabled,
  isTerminalAutoOpenOnPlay,
  canvasBgVariant,
  canvasBgColor,
  canvasBgOpacity,
  canvasGridSize,
  canvasControlVisibility,
  setSidebarVisible,
  setRightSidebarVisible,
  setMonitoringOpen,
  toggleAutofocus,
  toggleTerminalAutoOpenOnPlay,
  setCanvasBgVariant,
  setCanvasBgColor,
  setCanvasBgOpacity,
  setCanvasGridSize,
  setCanvasControlVisible,
  resetCanvasControlsVisibility,
}) => {
  const isDark = colorMode === 'dark';

  if (activeTab === 'settings-view') {
    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        <div className="border-b pb-3 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">View & Layout Settings</h1>
            <p className="text-xs text-slate-500 mt-0.5">Toggle panels, sidebars, and autofocus behaviors</p>
          </div>
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
            <Eye size={24} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <label
            htmlFor="setting-components-sidebar"
            aria-label="Components Sidebar Toggle"
            className={getSettingLabelClass(isDark)}
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold">Components Sidebar</span>
              <span className="text-xs opacity-60">Show left resource palette</span>
            </div>
            <input
              id="setting-components-sidebar"
              type="checkbox"
              aria-label="Components Sidebar"
              checked={isSidebarVisible}
              onChange={() => setSidebarVisible(!isSidebarVisible)}
              className="settings-checkbox"
            />
          </label>

          <label
            htmlFor="setting-utilities-sidebar"
            aria-label="Utilities Sidebar Toggle"
            className={getSettingLabelClass(isDark)}
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold">Utilities Sidebar</span>
              <span className="text-xs opacity-60">Show right configuration panel</span>
            </div>
            <input
              id="setting-utilities-sidebar"
              type="checkbox"
              aria-label="Utilities Sidebar"
              checked={isRightSidebarVisible}
              onChange={() => setRightSidebarVisible(!isRightSidebarVisible)}
              className="settings-checkbox"
            />
          </label>

          <label
            htmlFor="setting-simulation-panel"
            aria-label="Simulation Panel Toggle"
            className={getSettingLabelClass(isDark)}
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold">Simulation Panel</span>
              <span className="text-xs opacity-60">Show monitoring graph & telemetry</span>
            </div>
            <input
              id="setting-simulation-panel"
              type="checkbox"
              aria-label="Simulation Panel"
              checked={isMonitoringOpen}
              onChange={() => setMonitoringOpen(!isMonitoringOpen)}
              className="settings-checkbox"
            />
          </label>

          <label
            htmlFor="setting-autofocus"
            aria-label="Autofocus Toggle"
            className={getSettingLabelClass(isDark)}
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold">Autofocus</span>
              <span className="text-xs opacity-60">Auto zoom on node selection</span>
            </div>
            <input
              id="setting-autofocus"
              type="checkbox"
              aria-label="Autofocus"
              checked={isAutofocusEnabled}
              onChange={() => toggleAutofocus()}
              className="settings-checkbox"
            />
          </label>

          <label
            htmlFor="setting-terminal-auto-open"
            aria-label="Auto-open Terminal Toggle"
            className={getSettingLabelClass(isDark)}
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold">Auto-open Terminal on Play</span>
              <span className="text-xs opacity-60">Automatically open Kube Console when starting simulation</span>
            </div>
            <input
              id="setting-terminal-auto-open"
              type="checkbox"
              aria-label="Auto-open Terminal on Play"
              checked={Boolean(isTerminalAutoOpenOnPlay)}
              onChange={() => toggleTerminalAutoOpenOnPlay?.()}
              className="settings-checkbox"
            />
          </label>
        </div>

        {canvasControlVisibility && setCanvasControlVisible && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Canvas Controls</span>
              {resetCanvasControlsVisibility && (
                <button
                  type="button"
                  onClick={resetCanvasControlsVisibility}
                  className="text-xs font-bold text-blue-500 hover:text-blue-400"
                >
                  Reset Controls
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {CANVAS_CONTROL_DEFINITIONS.map((definition) => (
                <label
                  key={definition.id}
                  htmlFor={`setting-canvas-control-${definition.id}`}
                  className={getSettingLabelClass(isDark)}
                >
                  <span className="text-sm font-medium">{definition.title}</span>
                  <input
                    id={`setting-canvas-control-${definition.id}`}
                    type="checkbox"
                    aria-label={`Show ${definition.title}`}
                    checked={canvasControlVisibility[definition.id] !== false}
                    onChange={(event) => setCanvasControlVisible(definition.id, event.target.checked)}
                    className="settings-checkbox"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'settings-canvas') {
    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        <div className="border-b pb-3 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Canvas Grid Customization</h1>
            <p className="text-xs text-slate-500 mt-0.5">Customize background patterns, dot/line colors, and grid opacity</p>
          </div>
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
            <Grid size={24} />
          </div>
        </div>

        <div className="space-y-3">
          <span className="text-xs font-bold uppercase text-slate-400 tracking-wider block">Background Pattern</span>
          <div className="flex gap-3 max-w-md">
            <button
              type="button"
              onClick={() => setCanvasBgVariant('dots')}
              className={getPatternButtonClass(canvasBgVariant === 'dots', isDark)}
            >
              Dots Pattern
            </button>
            <button
              type="button"
              onClick={() => setCanvasBgVariant('lines')}
              className={getPatternButtonClass(canvasBgVariant === 'lines', isDark)}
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
                onClick={() => setCanvasBgColor('default')}
                className="text-xs font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw size={12} /> Reset Color
              </button>
            )}
          </div>

          <ColorPalette
            selectedColor={canvasBgColor}
            onSelect={setCanvasBgColor}
            className="max-w-md"
          />
        </div>

        <div className="space-y-3 max-w-md">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="canvas-grid-opacity-input" className="font-bold uppercase text-slate-400 tracking-wider">
              Opacity / Intensity
            </label>
            <span className="font-extrabold text-blue-500">{formatOpacityPercentage(canvasBgOpacity)}%</span>
          </div>
          <input
            id="canvas-grid-opacity-input"
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={canvasBgOpacity}
            onChange={(e) => setCanvasBgOpacity(Number.parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
        </div>

        {canvasGridSize !== undefined && setCanvasGridSize && (
          <div className="space-y-3 max-w-md">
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
              onChange={(e) => setCanvasGridSize(Number.parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>
        )}
      </div>
    );
  }

  return null;
};
