import { Sliders, Eye, Grid, RefreshCw, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from './Modal';
import { ColorPalette } from '@/components/UI/ColorPalette';
import { useSettingsModal, type SettingsTab } from '@/activities/modals';
import { CANVAS_CONTROL_DEFINITIONS } from '@/lib/canvasControls';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
}

/**
 * Settings modal (app settings): theme, layout, autosave settings, etc. (via `useSettingsModal`).
 */
export const SettingsModal = ({ isOpen, onClose, initialTab = 'view' }: SettingsModalProps) => {
  const {
    colorMode,
    activeTab,
    setActiveTab,
    getTabClass,
    isSidebarVisible,
    setSidebarVisible,
    isRightSidebarVisible,
    setRightSidebarVisible,
    isMonitoringOpen,
    setMonitoringOpen,
    isAutofocusEnabled,
    toggleAutofocus,
    isTerminalAutoOpenOnPlay,
    toggleTerminalAutoOpenOnPlay,
    canvasBgVariant,
    setCanvasBgVariant,
    canvasBgColor,
    setCanvasBgColor,
    canvasBgOpacity,
    canvasGridSize,
    setCanvasGridSize,
    canvasControlVisibility,
    setCanvasControlVisible,
    resetCanvasControlsVisibility,
    resetCanvasBgColor,
    handleOpacityChange,
    activeBtnClass,
    inactiveBtnClass,
  } = useSettingsModal(initialTab);

  const renderViewTab = () => (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
        <Eye size={16} className="text-blue-500" />
        <h3 className="font-bold text-sm tracking-tight">View & Layout Toggles</h3>
      </div>
      <div className="flex flex-col gap-2.5">
        {/* Toggle Components */}
        <label className={cn(
          "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
          colorMode === 'dark' ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
        )}>
          <div className="flex flex-col">
            <span className="text-xs font-bold">Components Sidebar</span>
            <span className="text-[10px] opacity-60">Show left panel</span>
          </div>
          <input
            type="checkbox"
            checked={isSidebarVisible}
            onChange={() => setSidebarVisible(!isSidebarVisible)}
            className="settings-checkbox"
            aria-label="Toggle Components Sidebar"
          />
        </label>

        {/* Toggle Utilities */}
        <label className={cn(
          "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
          colorMode === 'dark' ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
        )}>
          <div className="flex flex-col">
            <span className="text-xs font-bold">Utilities Sidebar</span>
            <span className="text-[10px] opacity-60">Show right panel</span>
          </div>
          <input
            type="checkbox"
            checked={isRightSidebarVisible}
            onChange={() => setRightSidebarVisible(!isRightSidebarVisible)}
            className="settings-checkbox"
            aria-label="Toggle Utilities Sidebar"
          />
        </label>

        {/* Toggle Simulation */}
        <label className={cn(
          "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
          colorMode === 'dark' ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
        )}>
          <div className="flex flex-col">
            <span className="text-xs font-bold">Simulation Panel</span>
            <span className="text-[10px] opacity-60">Show monitoring</span>
          </div>
          <input
            type="checkbox"
            checked={isMonitoringOpen}
            onChange={() => setMonitoringOpen(!isMonitoringOpen)}
            className="settings-checkbox"
            aria-label="Toggle Simulation Panel"
          />
        </label>

        {/* Toggle Autofocus */}
        <label className={cn(
          "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
          colorMode === 'dark' ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
        )}>
          <div className="flex flex-col">
            <span className="text-xs font-bold">Autofocus</span>
            <span className="text-[10px] opacity-60">Auto zoom on selection</span>
          </div>
          <input
            type="checkbox"
            checked={isAutofocusEnabled}
            onChange={() => toggleAutofocus()}
            className="settings-checkbox"
            aria-label="Toggle Autofocus"
          />
        </label>

        {/* Toggle Auto-open Terminal on Play */}
        <label className={cn(
          "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
          colorMode === 'dark' ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
        )}>
          <div className="flex flex-col">
            <span className="text-xs font-bold">Auto-open Terminal on Play</span>
            <span className="text-[10px] opacity-60">Automatically open Kube Console when starting simulation</span>
          </div>
          <input
            type="checkbox"
            checked={isTerminalAutoOpenOnPlay}
            onChange={() => toggleTerminalAutoOpenOnPlay()}
            className="settings-checkbox"
            aria-label="Toggle Auto-open Terminal on Play"
          />
        </label>
      </div>
    </div>
  );

  const renderCanvasTab = () => (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
        <Grid size={16} className="text-blue-500" />
        <h3 className="font-bold text-sm tracking-tight">Canvas Customization</h3>
      </div>

      {/* Background Pattern */}
      <div className="space-y-2">
        <span className="text-xs font-bold block">Background Pattern</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setCanvasBgVariant('dots')}
            className={cn(
              "flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition-all",
              canvasBgVariant === 'dots' ? activeBtnClass : inactiveBtnClass
            )}
          >
            Dots
          </button>
          <button
            type="button"
            onClick={() => setCanvasBgVariant('lines')}
            className={cn(
              "flex-1 py-2.5 px-4 rounded-xl border text-xs font-bold transition-all",
              canvasBgVariant === 'lines' ? activeBtnClass : inactiveBtnClass
            )}
          >
            Lines
          </button>
        </div>
      </div>

      {/* Color & Transparency Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">Grid/Dot Color</span>
          {canvasBgColor !== 'default' && (
            <button
              type="button"
              onClick={resetCanvasBgColor}
              className="text-[10px] font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 transition-colors"
            >
              <RefreshCw size={10} /> Reset to Default
            </button>
          )}
        </div>

        <ColorPalette
          selectedColor={canvasBgColor}
          onSelect={setCanvasBgColor}
          className="max-w-md"
        />
      </div>

      {/* Opacity/Brightness Control */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">Brightness / Opacity</span>
          <span className="font-semibold text-blue-500">{Math.round(canvasBgOpacity * 100)}%</span>
        </div>
        <input
          type="range"
          min="0.1"
          max="1.0"
          step="0.05"
          value={canvasBgOpacity}
          onChange={handleOpacityChange}
          className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          aria-label="Canvas Opacity"
        />
      </div>

      {/* Grid Snap Size */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">Grid Snap Size</span>
          <span className="font-semibold text-blue-500">{canvasGridSize}px</span>
        </div>
        <input
          type="range"
          min="8"
          max="64"
          step="4"
          value={canvasGridSize}
          onChange={(event) => setCanvasGridSize(Number.parseFloat(event.target.value))}
          className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          aria-label="Canvas Grid Size"
        />
      </div>
    </div>
  );

  const renderUtilitiesTab = () => (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-700/30">
        <div className="flex items-center gap-2">
          <LayoutGrid size={16} className="text-blue-500" />
          <h3 className="font-bold text-sm tracking-tight">Canvas Button Options</h3>
        </div>
        <button
          type="button"
          onClick={() => resetCanvasControlsVisibility()}
          className="text-[10px] font-bold text-blue-500 hover:text-blue-400"
        >
          Reset Controls
        </button>
      </div>
      <p className="text-[11px] opacity-60">
        Choose which utility buttons appear on the floating canvas toolbar.
      </p>
      <div className="flex flex-col gap-2">
        {CANVAS_CONTROL_DEFINITIONS.map((definition) => (
          <label
            key={definition.id}
            htmlFor={`settings-modal-control-${definition.id}`}
            className={cn(
              "flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all select-none",
              colorMode === 'dark'
                ? "bg-slate-800/40 border-slate-800 hover:bg-slate-800/60"
                : "bg-slate-50 border-slate-200 hover:bg-slate-100"
            )}
          >
            <span className="text-xs font-bold">{definition.title}</span>
            <input
              id={`settings-modal-control-${definition.id}`}
              type="checkbox"
              checked={canvasControlVisibility?.[definition.id] !== false}
              onChange={(event) => setCanvasControlVisible(definition.id, event.target.checked)}
              className="settings-checkbox"
              aria-label={`Toggle canvas control ${definition.title}`}
            />
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Application Settings"
      subtitle="Customize your simulation experience and workspace layout"
      icon={Sliders}
      iconColorClass="text-blue-500"
      widthClass="w-[720px]"
      maxHeightClass="h-[72vh]"
      disableScroll={true}
      disablePadding={true}
      compactHeader={true}
    >
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar Menu */}
        <div className={cn(
          "w-44 border-r p-4 space-y-1 shrink-0 flex flex-col overflow-y-auto custom-scrollbar",
          colorMode === 'dark' ? "bg-slate-900/50 border-slate-800" : "bg-slate-50 border-slate-200"
        )}>
          {/* Tab View */}
          <button
            type="button"
            onClick={() => setActiveTab('view')}
            className={cn(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('view')
            )}
          >
            <Eye size={15} />
            <span>View</span>
          </button>

          {/* Tab Canvas */}
          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className={cn(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('canvas')
            )}
          >
            <Grid size={15} />
            <span>Canvas</span>
          </button>

          {/* Tab Utilities */}
          <button
            type="button"
            onClick={() => setActiveTab('utilities')}
            className={cn(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('utilities')
            )}
          >
            <LayoutGrid size={15} />
            <span>Utilities</span>
          </button>
        </div>

        {/* Right Active Panel */}
        <div className="flex-1 min-w-0 p-6 overflow-y-auto custom-scrollbar">
          {activeTab === 'view' && renderViewTab()}
          {activeTab === 'canvas' && renderCanvasTab()}
          {activeTab === 'utilities' && renderUtilitiesTab()}
        </div>
      </div>
    </Modal>
  );
};
