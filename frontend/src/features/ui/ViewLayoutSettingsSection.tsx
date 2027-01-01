import React from 'react';

export interface ViewLayoutSettingsSectionProps {
  readonly colorMode: 'dark' | 'light';
  readonly isSidebarVisible: boolean;
  readonly isRightSidebarVisible: boolean;
  readonly isMonitoringOpen: boolean;
  readonly isAutofocusEnabled: boolean;
  readonly isTerminalAutoOpenOnPlay?: boolean;
  readonly cardDensity?: 'compact' | 'normal';
  readonly showSecretValues?: boolean;
  readonly setSidebarVisible: (val: boolean) => void;
  readonly setRightSidebarVisible: (val: boolean) => void;
  readonly setMonitoringOpen: (val: boolean) => void;
  readonly toggleAutofocus: () => void;
  readonly toggleTerminalAutoOpenOnPlay?: () => void;
  readonly setCardDensity?: (density: 'compact' | 'normal') => void;
  readonly setShowSecretValues?: (show: boolean) => void;
}

const getSettingLabelClass = (isDark: boolean) =>
  isDark
    ? 'flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all select-none bg-slate-900 border-slate-800 hover:bg-slate-800/60'
    : 'flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition-all select-none bg-white border-slate-200 hover:bg-slate-50';

/** Shared View & Layout toggle grid used by the settings modal and backstage settings tab. */
export const ViewLayoutSettingsSection: React.FC<ViewLayoutSettingsSectionProps> = ({
  colorMode,
  isSidebarVisible,
  isRightSidebarVisible,
  isMonitoringOpen,
  isAutofocusEnabled,
  isTerminalAutoOpenOnPlay,
  cardDensity,
  showSecretValues,
  setSidebarVisible,
  setRightSidebarVisible,
  setMonitoringOpen,
  toggleAutofocus,
  toggleTerminalAutoOpenOnPlay,
  setCardDensity,
  setShowSecretValues,
}) => {
  const isDark = colorMode === 'dark';
  const labelClass = getSettingLabelClass(isDark);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label htmlFor="setting-components-sidebar" className={labelClass}>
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

      <label htmlFor="setting-utilities-sidebar" className={labelClass}>
        <div className="flex flex-col">
          <span className="text-sm font-bold">Configuration Sidebar</span>
          <span className="text-xs opacity-60">Show right configuration panel</span>
        </div>
        <input
          id="setting-utilities-sidebar"
          type="checkbox"
          aria-label="Configuration Sidebar"
          checked={isRightSidebarVisible}
          onChange={() => setRightSidebarVisible(!isRightSidebarVisible)}
          className="settings-checkbox"
        />
      </label>

      <label htmlFor="setting-simulation-panel" className={labelClass}>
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

      <label htmlFor="setting-autofocus" className={labelClass}>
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

      <label htmlFor="setting-terminal-auto-open" className={labelClass}>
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

      {cardDensity !== undefined && setCardDensity && (
        <label htmlFor="setting-card-density" className={labelClass}>
          <div className="flex flex-col">
            <span className="text-sm font-bold">Normal Card Density</span>
            <span className="text-xs opacity-60">Use at least 10px text on canvas cards</span>
          </div>
          <input
            id="setting-card-density"
            type="checkbox"
            aria-label="Normal Card Density"
            checked={cardDensity === 'normal'}
            onChange={() => setCardDensity(cardDensity === 'normal' ? 'compact' : 'normal')}
            className="settings-checkbox"
          />
        </label>
      )}

      {showSecretValues !== undefined && setShowSecretValues && (
        <label htmlFor="setting-show-secret-values" className={labelClass}>
          <div className="flex flex-col">
            <span className="text-sm font-bold">Show Secret Values</span>
            <span className="text-xs opacity-60">Display Secret values in plaintext on canvas cards</span>
          </div>
          <input
            id="setting-show-secret-values"
            type="checkbox"
            aria-label="Show Secret Values"
            checked={showSecretValues}
            onChange={() => setShowSecretValues(!showSecretValues)}
            className="settings-checkbox"
          />
        </label>
      )}
    </div>
  );
};
