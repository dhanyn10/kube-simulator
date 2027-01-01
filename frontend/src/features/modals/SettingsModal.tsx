import { Sliders, Eye, Grid, LayoutGrid, ScrollText } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { Modal } from '@/features/ui/Modal';
import { useSettingsModal, type SettingsTab } from './useSettingsModal';
import { ViewLayoutSettingsSection } from '@/features/ui/ViewLayoutSettingsSection';
import { CanvasAppearanceSettingsSection } from '@/features/ui/CanvasAppearanceSettingsSection';
import { CanvasControlsSettingsSection } from '@/features/ui/CanvasControlsSettingsSection';
import { LogRetentionSettingsSection } from '@/features/ui/LogRetentionSettingsSection';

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
    cardDensity,
    setCardDensity,
    showSecretValues,
    setShowSecretValues,
    syntheticLogThrottleMs,
    setSyntheticLogThrottleMs,
    canvasBgVariant,
    setCanvasBgVariant,
    canvasBgColor,
    setCanvasBgColor,
    canvasBgOpacity,
    setCanvasBgOpacity,
    canvasGridSize,
    setCanvasGridSize,
    canvasControlVisibility,
    setCanvasControlVisible,
    resetCanvasControlsVisibility,
    resetCanvasBgColor,
  } = useSettingsModal(initialTab);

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
        <div className={classNames(
          "w-44 border-r p-4 space-y-1 shrink-0 flex flex-col overflow-y-auto custom-scrollbar",
          colorMode === 'dark' ? "bg-slate-900/50 border-slate-800" : "bg-slate-50 border-slate-200"
        )}>
          <button
            type="button"
            onClick={() => setActiveTab('view')}
            className={classNames(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('view')
            )}
          >
            <Eye size={15} />
            <span>View</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className={classNames(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('canvas')
            )}
          >
            <Grid size={15} />
            <span>Canvas</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('utilities')}
            className={classNames(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('utilities')
            )}
          >
            <LayoutGrid size={15} />
            <span>Utilities</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={classNames(
              "w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-bold transition-all text-left",
              getTabClass('logs')
            )}
            data-testid="settings-tab-logs"
          >
            <ScrollText size={15} />
            <span>Logs</span>
          </button>
        </div>

        {/* Right Active Panel */}
        <div className="flex-1 min-w-0 p-6 overflow-y-auto custom-scrollbar">
          {activeTab === 'view' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
                <Eye size={16} className="text-blue-500" />
                <h3 className="font-bold text-sm tracking-tight">View & Layout Toggles</h3>
              </div>
              <ViewLayoutSettingsSection
                colorMode={colorMode}
                isSidebarVisible={isSidebarVisible}
                isRightSidebarVisible={isRightSidebarVisible}
                isMonitoringOpen={isMonitoringOpen}
                isAutofocusEnabled={isAutofocusEnabled}
                isTerminalAutoOpenOnPlay={isTerminalAutoOpenOnPlay}
                setSidebarVisible={setSidebarVisible}
                setRightSidebarVisible={setRightSidebarVisible}
                setMonitoringOpen={setMonitoringOpen}
                toggleAutofocus={toggleAutofocus}
                toggleTerminalAutoOpenOnPlay={toggleTerminalAutoOpenOnPlay}
                cardDensity={cardDensity}
                setCardDensity={setCardDensity}
                showSecretValues={showSecretValues}
                setShowSecretValues={setShowSecretValues}
              />
            </div>
          )}

          {activeTab === 'canvas' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
                <Grid size={16} className="text-blue-500" />
                <h3 className="font-bold text-sm tracking-tight">Canvas Customization</h3>
              </div>
              <CanvasAppearanceSettingsSection
                colorMode={colorMode}
                canvasBgVariant={canvasBgVariant}
                canvasBgColor={canvasBgColor}
                canvasBgOpacity={canvasBgOpacity}
                canvasGridSize={canvasGridSize}
                setCanvasBgVariant={setCanvasBgVariant}
                setCanvasBgColor={setCanvasBgColor}
                setCanvasBgOpacity={setCanvasBgOpacity}
                setCanvasGridSize={setCanvasGridSize}
                resetCanvasBgColor={resetCanvasBgColor}
              />
            </div>
          )}

          {activeTab === 'utilities' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
                <LayoutGrid size={16} className="text-blue-500" />
                <h3 className="font-bold text-sm tracking-tight">Canvas Button Options</h3>
              </div>
              <p className="text-[11px] opacity-60">
                Choose which utility buttons appear on the floating canvas toolbar.
              </p>
              <CanvasControlsSettingsSection
                colorMode={colorMode}
                title="Toolbar Buttons"
                canvasControlVisibility={canvasControlVisibility}
                setCanvasControlVisible={setCanvasControlVisible}
                resetCanvasControlsVisibility={resetCanvasControlsVisibility}
              />
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 pb-2 border-b border-dashed border-slate-700/30">
                <ScrollText size={16} className="text-blue-500" />
                <h3 className="font-bold text-sm tracking-tight">Log Retention</h3>
              </div>
              <p className="text-[11px] opacity-60">
                Control how long application logs are kept and the maximum disk space they may use.
              </p>
              <LogRetentionSettingsSection
                colorMode={colorMode}
                isActive={isOpen && activeTab === 'logs'}
                throttleMs={syntheticLogThrottleMs}
                setThrottleMs={setSyntheticLogThrottleMs}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
