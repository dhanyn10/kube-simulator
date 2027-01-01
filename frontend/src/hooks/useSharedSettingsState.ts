import { useFlowStore } from '@/store';
import { setMonitoringOpenWithReset } from '@/features/monitoring/systemMonitorSession';

/**
 * Shared flow-store selectors for the Settings and File backstage views.
 *
 * Centralizes sidebar, monitoring, autofocus, terminal, and canvas background
 * state so both views stay in sync and avoid duplicated subscription blocks.
 *
 * @returns Current values and bound setters/togglers for sidebar visibility,
 * monitoring, autofocus, terminal auto-open, and canvas background controls.
 * @remarks Monitoring updates are routed through `setMonitoringOpenWithReset`
 * so opening the monitor resets its session state consistently.
 */
export const useSharedSettingsState = () => {
  const isSidebarVisible = useFlowStore((state) => state.isSidebarVisible);
  const isRightSidebarVisible = useFlowStore((state) => state.isRightSidebarVisible);
  const isMonitoringOpen = useFlowStore((state) => state.isMonitoringOpen);
  const isAutofocusEnabled = useFlowStore((state) => state.isAutofocusEnabled);
  const isTerminalAutoOpenOnPlay = useFlowStore((state) => state.isTerminalAutoOpenOnPlay);

  const setSidebarVisible = useFlowStore((state) => state.setSidebarVisible);
  const setRightSidebarVisible = useFlowStore((state) => state.setRightSidebarVisible);
  const toggleAutofocus = useFlowStore((state) => state.toggleAutofocus);
  const toggleTerminalAutoOpenOnPlay = useFlowStore((state) => state.toggleTerminalAutoOpenOnPlay);

  const canvasBgVariant = useFlowStore((state) => state.canvasBgVariant);
  const canvasBgColor = useFlowStore((state) => state.canvasBgColor);
  const canvasBgOpacity = useFlowStore((state) => state.canvasBgOpacity);
  const canvasGridSize = useFlowStore((state) => state.canvasGridSize);
  const canvasControlVisibility = useFlowStore((state) => state.canvasControlVisibility);
  const cardDensity = useFlowStore((state) => state.cardDensity);
  const showSecretValues = useFlowStore((state) => state.showSecretValues);

  const setCanvasBgVariant = useFlowStore((state) => state.setCanvasBgVariant);
  const setCanvasBgColor = useFlowStore((state) => state.setCanvasBgColor);
  const setCanvasBgOpacity = useFlowStore((state) => state.setCanvasBgOpacity);
  const setCanvasGridSize = useFlowStore((state) => state.setCanvasGridSize);
  const setCanvasControlVisible = useFlowStore((state) => state.setCanvasControlVisible);
  const resetCanvasControlsVisibility = useFlowStore((state) => state.resetCanvasControlsVisibility);
  const setCardDensity = useFlowStore((state) => state.setCardDensity);
  const setShowSecretValues = useFlowStore((state) => state.setShowSecretValues);

  return {
    isSidebarVisible,
    isRightSidebarVisible,
    isMonitoringOpen,
    setMonitoringOpen: setMonitoringOpenWithReset,
    isAutofocusEnabled,
    isTerminalAutoOpenOnPlay,
    setSidebarVisible,
    setRightSidebarVisible,
    toggleAutofocus,
    toggleTerminalAutoOpenOnPlay,
    canvasBgVariant,
    canvasBgColor,
    canvasBgOpacity,
    canvasGridSize,
    canvasControlVisibility,
    cardDensity,
    showSecretValues,
    setShowSecretValues,
    setCanvasBgVariant,
    setCanvasBgColor,
    setCanvasBgOpacity,
    setCanvasGridSize,
    setCanvasControlVisible,
    resetCanvasControlsVisibility,
    setCardDensity,
  };
};
