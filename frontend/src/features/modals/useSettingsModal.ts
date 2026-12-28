import { useState, useEffect, ChangeEvent } from 'react';
import { useFlowStore } from '@/store';
import { useSharedSettingsState } from '@/hooks/useSharedSettingsState';

export type SettingsTab = 'view' | 'canvas' | 'utilities' | 'logs';

/**
 * Hook that manages the settings modal tabs and the sidebar, monitoring, autofocus,
 * and canvas background settings stored in the flow store.
 *
 * @param initialTab - Tab selected when the modal opens; defaults to `'view'`.
 * @returns An object with the active tab and `getTabClass`, the current settings values
 * and their setters/togglers from `useSharedSettingsState`, synthetic log throttle
 * controls, `resetCanvasBgColor`, `handleOpacityChange`, and the active/inactive
 * button class strings.
 * @remarks Reads and writes settings through the flow store so changes apply immediately;
 * the active tab syncs whenever `initialTab` changes, and `handleOpacityChange`
 * parses the slider value to a float.
 */
export const useSettingsModal = (initialTab: SettingsTab = 'view') => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const sharedSettings = useSharedSettingsState();
  const { setCanvasBgColor, setCanvasBgOpacity } = sharedSettings;
  const syntheticLogThrottleMs = useFlowStore((state) => state.syntheticLogThrottleMs);
  const setSyntheticLogThrottleMs = useFlowStore((state) => state.setSyntheticLogThrottleMs);

  /** Resets the canvas background color to its default variant. */
  const resetCanvasBgColor = () => {
    setCanvasBgColor('default');
  };

  /**
   * Updates the canvas background opacity from the slider input value.
   *
   * @param e - Change event from the opacity range input.
   */
  const handleOpacityChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCanvasBgOpacity(Number.parseFloat(e.target.value));
  };

  /**
   * Builds the tab button class string for the active color mode.
   *
   * @param tab - Settings tab to style.
   * @returns Class names highlighting the tab when selected.
   */
  const getTabClass = (tab: SettingsTab) => {
    const isSelected = activeTab === tab;
    if (colorMode === 'dark') {
      return isSelected
        ? 'bg-slate-800 text-blue-400'
        : 'text-slate-400 hover:bg-slate-800/30 hover:text-slate-200';
    }
    return isSelected
      ? 'bg-white text-blue-600 shadow-sm border border-slate-200/50'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900';
  };

  const activeBtnClass =
    'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/10 border-blue-600';
  const inactiveBtnClass =
    colorMode === 'dark'
      ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-300'
      : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700';

  return {
    ...sharedSettings,
    colorMode,
    activeTab,
    setActiveTab,
    getTabClass,
    syntheticLogThrottleMs,
    setSyntheticLogThrottleMs,
    resetCanvasBgColor,
    handleOpacityChange,
    activeBtnClass,
    inactiveBtnClass,
  };
};
