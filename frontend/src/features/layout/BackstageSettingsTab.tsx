import React from 'react';
import { Eye, Grid } from 'lucide-react';
import { BackstageTab } from './fileBackstageHelpers';
import { ViewLayoutSettingsSection } from '@/features/ui/ViewLayoutSettingsSection';
import { CanvasAppearanceSettingsSection } from '@/features/ui/CanvasAppearanceSettingsSection';
import { CanvasControlsSettingsSection } from '@/features/ui/CanvasControlsSettingsSection';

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
  readonly cardDensity?: 'compact' | 'normal';
  readonly showSecretValues?: boolean;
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
  readonly setCardDensity?: (density: 'compact' | 'normal') => void;
  readonly setShowSecretValues?: (show: boolean) => void;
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
  cardDensity,
  showSecretValues,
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
  setCardDensity,
  setShowSecretValues,
}) => {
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

        {canvasControlVisibility && setCanvasControlVisible && resetCanvasControlsVisibility && (
          <CanvasControlsSettingsSection
            colorMode={colorMode}
            canvasControlVisibility={canvasControlVisibility}
            setCanvasControlVisible={setCanvasControlVisible}
            resetCanvasControlsVisibility={resetCanvasControlsVisibility}
          />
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
          resetCanvasBgColor={() => setCanvasBgColor('default')}
        />
      </div>
    );
  }

  return null;
};
