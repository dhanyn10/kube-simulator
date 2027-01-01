import type { FlowState } from '@/store/types';
import { normalizeCanvasGridSize } from '@/features/canvas/layoutGeometry';
import { normalizeCanvasControlVisibility } from '@/constants/canvasControls';
import { clampThrottleWindowMs } from '@/features/logging/logThrottle';

/**
 * Parses settings JSON string and applies valid fields to state.
 *
 * @param val Settings JSON string
 * @param set Store state setter
 */
export const applyParsedSettings = (val: string, set: (state: Partial<FlowState>) => void): void => {
  try {
    const settings = JSON.parse(val);
    set({
      ...(typeof settings.isSidebarVisible === 'boolean' ? { isSidebarVisible: settings.isSidebarVisible } : {}),
      ...(typeof settings.isRightSidebarVisible === 'boolean' ? { isRightSidebarVisible: settings.isRightSidebarVisible } : {}),
      ...(typeof settings.isAutofocusEnabled === 'boolean' ? { isAutofocusEnabled: settings.isAutofocusEnabled } : {}),
      ...(typeof settings.isMonitoringOpen === 'boolean' ? { isMonitoringOpen: settings.isMonitoringOpen } : {}),
      ...(typeof settings.isTerminalAutoOpenOnPlay === 'boolean' ? { isTerminalAutoOpenOnPlay: settings.isTerminalAutoOpenOnPlay } : {}),
      ...(settings.canvasBgVariant === 'dots' || settings.canvasBgVariant === 'lines' ? { canvasBgVariant: settings.canvasBgVariant } : {}),
      ...(typeof settings.canvasBgColor === 'string' ? { canvasBgColor: settings.canvasBgColor } : {}),
      ...(typeof settings.canvasBgOpacity === 'number' ? { canvasBgOpacity: settings.canvasBgOpacity } : {}),
      ...(typeof settings.canvasGridSize === 'number' ? { canvasGridSize: normalizeCanvasGridSize(settings.canvasGridSize) } : {}),
      ...(settings.canvasControlVisibility && typeof settings.canvasControlVisibility === 'object'
        ? { canvasControlVisibility: normalizeCanvasControlVisibility(settings.canvasControlVisibility) }
        : {}),
      ...(typeof settings.syntheticLogThrottleMs === 'number'
        ? { syntheticLogThrottleMs: clampThrottleWindowMs(settings.syntheticLogThrottleMs) }
        : {}),
      ...(settings.cardDensity === 'compact' || settings.cardDensity === 'normal'
        ? { cardDensity: settings.cardDensity }
        : {}),
      ...(typeof settings.showSecretValues === 'boolean'
        ? { showSecretValues: settings.showSecretValues }
        : {}),
    });
  } catch {
    // Handled silently
  }
};
