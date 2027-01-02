/** Theme, layout, persistence, and history settings state for the flow store. */

import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import { getBackendGateway } from '@/gateway';
import { loadConfigMapsFromLocal } from '@/storage/configMapStorage';
import { loadSecretsFromLocal } from '@/storage/secretStorage';
import { loadResourceLimitsFromLocal, saveResourceLimitsToLocal } from '@/storage/resourceLimitStorage';
import { loadHpasFromLocal, saveHpasToLocal } from '@/storage/hpaStorage';
import { loadVpasFromLocal, saveVpasToLocal } from '@/storage/vpaStorage';
import { loadRolesFromLocal, saveRolesToLocal } from '@/storage/roleStorage';
import { mergeEmbeddedResourceLimitItems, normalizeResourceLimitItems } from '@/domain/k8s/resourceLimitItems';
import { mergeEmbeddedHpaItems } from '@/domain/k8s/hpaItems';
import { mergeEmbeddedVpaItems } from '@/domain/k8s/vpaItems';
import { mergeEmbeddedRoleItems } from '@/domain/k8s/roleItems';
import { hydrateNodes } from '@/store/nodeHelpers';
import { logger } from '@/features/logging/logger';
import { applyParsedSettings } from '@/store/handlers/uiHelpers';
import {
  DEFAULT_SYNTHETIC_LOG_THROTTLE_MS,
  clampThrottleWindowMs,
  setSyntheticLogThrottleWindowMs,
} from '@/features/logging/logThrottle';
import { DEFAULT_CANVAS_GRID_SIZE, normalizeCanvasGridSize } from '@/features/canvas/layoutGeometry';
import {
  DEFAULT_CANVAS_CONTROL_VISIBILITY,
  isCanvasControlId,
} from '@/constants/canvasControls';
import { getMetricsChannel } from '@/features/simulation/simulationManager';
import type { UiSlice } from './uiSliceTypes';
import { saveSettingIfAvailable } from './uiSliceShared';

const getRuntime = () => typeof globalThis !== 'undefined' ? (globalThis as any).runtime : undefined;
type Setter = (partial: Partial<FlowState> | ((state: FlowState) => Partial<FlowState>)) => void;
const parseIamUsersSetting = (val: string): FlowState['iamUsers'] | null => {
  if (!val) return null;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? (parsed as FlowState['iamUsers']) : null;
  } catch (error) {
    logger.error('Failed to parse kube_iam_users settings json', error);
    return null;
  }
};
const fallbackToLegacySettings = (set: Setter) => {
  const gw = getBackendGateway();
  void Promise.all([gw.getSetting('isSidebarVisible'), gw.getSetting('isRightSidebarVisible')]).then(([sidebar, rightSidebar]) => {
    set({
      ...(sidebar !== '' ? { isSidebarVisible: sidebar === 'true' } : {}),
      ...(rightSidebar !== '' ? { isRightSidebarVisible: rightSidebar === 'true' } : {}),
    });
  }).catch(() => {});
};

interface AutosavedLibraries {
  resourceLimits: Awaited<ReturnType<typeof loadResourceLimitsFromLocal>>;
  hpas: Awaited<ReturnType<typeof loadHpasFromLocal>>;
  vpas: Awaited<ReturnType<typeof loadVpasFromLocal>>;
  roles: Awaited<ReturnType<typeof loadRolesFromLocal>>;
}

const restoreAutosavedProfile = (
  set: Setter,
  get: () => FlowState,
  libraries: AutosavedLibraries,
  content: string,
): void => {
  if (!content) return;
  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges) || parsed.nodes.length === 0) return;
    const nodesWithStrings = parsed.nodes.map((n: any) => ({ ...n, id: String(n.id), parentId: n.parentId ? String(n.parentId) : undefined }));
    const hydrated = hydrateNodes(nodesWithStrings, () => get());
    const mergedLimits = mergeEmbeddedResourceLimitItems(hydrated, libraries.resourceLimits);
    if (mergedLimits.added.length > 0) {
      libraries.resourceLimits = mergedLimits.items;
      set({ savedResourceLimits: libraries.resourceLimits });
      void saveResourceLimitsToLocal(libraries.resourceLimits);
    }
    const mergedHpas = mergeEmbeddedHpaItems(hydrated, libraries.hpas);
    if (mergedHpas.added.length > 0) {
      libraries.hpas = mergedHpas.items;
      set({ savedHpas: libraries.hpas });
      void saveHpasToLocal(libraries.hpas);
    }
    const mergedVpas = mergeEmbeddedVpaItems(hydrated, libraries.vpas);
    if (mergedVpas.added.length > 0) {
      libraries.vpas = mergedVpas.items;
      set({ savedVpas: libraries.vpas });
      void saveVpasToLocal(libraries.vpas);
    }
    const mergedRoles = mergeEmbeddedRoleItems(hydrated, libraries.roles);
    if (mergedRoles.added.length > 0) {
      libraries.roles = mergedRoles.items;
      set({ savedRoles: libraries.roles });
      void saveRolesToLocal(libraries.roles);
    }
    set({ nodes: hydrated, edges: parsed.edges });
    logger.info('[Autosave] Restored latest profile from auto_saved_profile_content');
  } catch (error) { logger.error('[Autosave] Failed to parse auto_saved_profile_content', error); }
};

type Picked = Pick<UiSlice,
  'colorMode'|'toggleColorMode'|'setColorMode'|'cardDensity'|'setCardDensity'|'showSecretValues'|'setShowSecretValues'|
  'globalEdgeColor'|'globalEdgeErrorColor'|'setGlobalEdgeColors'|
  'draggingSidebarItem'|'setDraggingSidebarItem'|
  'isAutosaveEnabled'|'toggleAutosave'|
  'isAutofocusEnabled'|'toggleAutofocus'|
  'isTerminalAutoOpenOnPlay'|'setTerminalAutoOpenOnPlay'|'toggleTerminalAutoOpenOnPlay'|
  'syntheticLogThrottleMs'|'setSyntheticLogThrottleMs'|
  'isSidebarVisible'|'isRightSidebarVisible'|'setSidebarVisible'|'setRightSidebarVisible'|
  'isSidebarDetached'|'isRightSidebarDetached'|'setSidebarDetached'|'setRightSidebarDetached'|
  'isMonitoringOpen'|'isMonitoringDetached'|'setMonitoringOpen'|'setMonitoringDetached'|
  'systemResources'|'setSystemResources'|
  'visibleWidgets'|'toggleWidget'|
  'customImages'|'addCustomImage'|'deleteCustomImage'|
  'canvasBgVariant'|'canvasBgColor'|'canvasBgOpacity'|'canvasGridSize'|'canvasControlVisibility'|'setCanvasBgVariant'|'setCanvasBgColor'|'setCanvasBgOpacity'|'setCanvasGridSize'|'setCanvasControlVisible'|'resetCanvasControlsVisibility'|
  'isHistoryViewOpen'|'setHistoryViewOpen'|'historyLogs'|'currentHistoryIndex'|'isHistoryLoading'|'fetchHistoryLogs'|
  'saveSettingsJson'|'loadSettingsJson'
>;

/** Creates theme, layout, persistence, and history settings state. */
export const createUiSettingsSlice: StateCreator<FlowState, [], [], Picked> = (set, get) => ({
  colorMode: 'dark',
  cardDensity: 'compact',
  showSecretValues: true,
  globalEdgeColor: 'var(--color-mat-indigo)', globalEdgeErrorColor: 'var(--color-mat-red)',
  draggingSidebarItem: null, isAutosaveEnabled: true, isAutofocusEnabled: false, isTerminalAutoOpenOnPlay: false,
  syntheticLogThrottleMs: DEFAULT_SYNTHETIC_LOG_THROTTLE_MS,
  isSidebarVisible: true, isRightSidebarVisible: true, isSidebarDetached: false, isRightSidebarDetached: false,
  isMonitoringOpen: false, isMonitoringDetached: false, systemResources: null,
  visibleWidgets: ['hardware-budget', 'object-stats'], customImages: ['my-web-app:v1.0', 'backend-api:latest'],
  canvasBgVariant: 'dots', canvasBgColor: 'default', canvasBgOpacity: 0.6, canvasGridSize: DEFAULT_CANVAS_GRID_SIZE,
  canvasControlVisibility: { ...DEFAULT_CANVAS_CONTROL_VISIBILITY },
  isHistoryViewOpen: false, historyLogs: [], currentHistoryIndex: null, isHistoryLoading: false,
  fetchHistoryLogs: async () => {
    set({ isHistoryLoading: true });
    try {
      const gw = getBackendGateway();
      const logs = await gw.getHistoryLogs();
      if (Array.isArray(logs)) set({ historyLogs: [...logs].reverse() });
      const idx = await gw.getCurrentHistoryIndex();
      set({ currentHistoryIndex: idx });
    } finally { set({ isHistoryLoading: false }); }
  },
  setHistoryViewOpen: (open) => set({ isHistoryViewOpen: open, isRightSidebarVisible: open }),
  saveSettingsJson: () => {
    const state = get();
    saveSettingIfAvailable('app_settings_json', JSON.stringify({
      isSidebarVisible: state.isSidebarVisible, isRightSidebarVisible: state.isRightSidebarVisible,
      isAutofocusEnabled: state.isAutofocusEnabled, isMonitoringOpen: state.isMonitoringOpen,
      isTerminalAutoOpenOnPlay: state.isTerminalAutoOpenOnPlay, canvasBgVariant: state.canvasBgVariant,
      canvasBgColor: state.canvasBgColor, canvasBgOpacity: state.canvasBgOpacity,
      canvasGridSize: state.canvasGridSize, canvasControlVisibility: state.canvasControlVisibility,
      syntheticLogThrottleMs: state.syntheticLogThrottleMs, cardDensity: state.cardDensity,
      showSecretValues: state.showSecretValues,
    }));
  },
  loadSettingsJson: () => {
    void loadConfigMapsFromLocal().then((savedCMs) => { if (savedCMs?.length) set({ savedConfigMaps: savedCMs }); });
    void loadSecretsFromLocal().then((savedSecs) => { if (savedSecs?.length) set({ savedSecrets: savedSecs }); });
    const gw = getBackendGateway();
    void Promise.all([
      loadResourceLimitsFromLocal(),
      loadHpasFromLocal(),
      loadVpasFromLocal(),
      loadRolesFromLocal(),
      gw.getSetting('auto_saved_profile_content'),
    ]).then(([savedLimits, savedHpas, savedVpas, savedRoles, content]) => {
      const resourceLimits = normalizeResourceLimitItems(savedLimits ?? []);
      const hpas = savedHpas ?? [];
      const vpas = savedVpas ?? [];
      const roles = savedRoles ?? [];
      if (resourceLimits.length) set({ savedResourceLimits: resourceLimits });
      if (hpas.length) set({ savedHpas: hpas });
      if (vpas.length) set({ savedVpas: vpas });
      if (roles.length) set({ savedRoles: roles });
      restoreAutosavedProfile(set, get, { resourceLimits, hpas, vpas, roles }, content);
    });
    void gw.getSetting('app_settings_json').then((val: string) => {
      if (val) applyParsedSettings(val, set);
      else fallbackToLegacySettings(set);
      // Sync the throttle module with the persisted window (default when absent).
      setSyntheticLogThrottleWindowMs(get().syntheticLogThrottleMs);
    });
    void gw.getSetting('active_identity').then((val: string) => { if (val) set({ activeIdentity: val }); });
    void gw.getSetting('minimap_position').then((val: string) => { if (val === 'bottom-left' || val === 'bottom-right' || val === 'top-right') set({ minimapPosition: val }); });
    void gw.getSetting('kube_iam_users').then((val: string) => {
      const parsedUsers = parseIamUsersSetting(val);
      if (parsedUsers) set({ iamUsers: parsedUsers });
    });
  },
  setCanvasBgVariant: (variant) => { set({ canvasBgVariant: variant }); get().saveSettingsJson(); },
  setCanvasBgColor: (color) => { set({ canvasBgColor: color }); get().saveSettingsJson(); },
  setCanvasBgOpacity: (opacity) => { set({ canvasBgOpacity: opacity }); get().saveSettingsJson(); },
  setCanvasGridSize: (size) => { set({ canvasGridSize: normalizeCanvasGridSize(size) }); get().saveSettingsJson(); },
  setCanvasControlVisible: (id, visible) => {
    if (!isCanvasControlId(id)) return;
    set((state) => ({
      canvasControlVisibility: { ...state.canvasControlVisibility, [id]: visible },
    }));
    get().saveSettingsJson();
  },
  resetCanvasControlsVisibility: () => {
    set({ canvasControlVisibility: { ...DEFAULT_CANVAS_CONTROL_VISIBILITY } });
    get().saveSettingsJson();
  },
  toggleColorMode: () => {
    const newMode = get().colorMode === 'dark' ? 'light' : 'dark';
    set({ colorMode: newMode }); saveSettingIfAvailable('color_mode', newMode);
    getMetricsChannel()?.postMessage({ type: 'THEME_SYNC', colorMode: newMode });
    getRuntime()?.EventsEmit?.('theme-sync', newMode);
  },
  setColorMode: (mode) => {
    set({ colorMode: mode }); saveSettingIfAvailable('color_mode', mode);
    getMetricsChannel()?.postMessage({ type: 'THEME_SYNC', colorMode: mode });
    getRuntime()?.EventsEmit?.('theme-sync', mode);
  },
  setCardDensity: (density) => {
    set({ cardDensity: density });
    get().saveSettingsJson();
  },
  setShowSecretValues: (show) => {
    set({ showSecretValues: show });
    get().saveSettingsJson();
  },
  setGlobalEdgeColors: (color, errorColor) => { set({ globalEdgeColor: color, globalEdgeErrorColor: errorColor }); saveSettingIfAvailable('globalEdgeColor', color); saveSettingIfAvailable('globalEdgeErrorColor', errorColor); },
  setDraggingSidebarItem: (item) => { set({ draggingSidebarItem: item }); if (!item) set((state) => ({ nodes: state.nodes.map((n) => ((n.data?.isHovered || n.data?.dropFeedback) ? { ...n, data: { ...n.data, isHovered: false, dropFeedback: undefined } } : n)) })); },
  toggleAutosave: () => set((state) => { const nextVal = !state.isAutosaveEnabled; saveSettingIfAvailable('isAutosaveEnabled', String(nextVal)); return { isAutosaveEnabled: nextVal }; }),
  toggleAutofocus: () => { set((state) => ({ isAutofocusEnabled: !state.isAutofocusEnabled })); get().saveSettingsJson(); },
  setTerminalAutoOpenOnPlay: (open) => { set({ isTerminalAutoOpenOnPlay: open }); get().saveSettingsJson(); },
  toggleTerminalAutoOpenOnPlay: () => { set((state) => ({ isTerminalAutoOpenOnPlay: !state.isTerminalAutoOpenOnPlay })); get().saveSettingsJson(); },
  setSyntheticLogThrottleMs: (ms) => {
    const clamped = clampThrottleWindowMs(ms);
    set({ syntheticLogThrottleMs: clamped });
    setSyntheticLogThrottleWindowMs(clamped);
    get().saveSettingsJson();
  },
  setSidebarVisible: (visible) => { set({ isSidebarVisible: visible }); saveSettingIfAvailable('isSidebarVisible', String(visible)); get().saveSettingsJson(); },
  setRightSidebarVisible: (visible) => { set({ isRightSidebarVisible: visible }); saveSettingIfAvailable('isRightSidebarVisible', String(visible)); get().saveSettingsJson(); },
  setSidebarDetached: (detached) => set({ isSidebarDetached: detached }), setRightSidebarDetached: (detached) => set({ isRightSidebarDetached: detached }),
  setMonitoringOpen: (open) => { set({ isMonitoringOpen: open }); get().saveSettingsJson(); }, setMonitoringDetached: (detached) => set({ isMonitoringDetached: detached }),
  setSystemResources: (resources) => set({ systemResources: resources }),
  toggleWidget: (widgetId) => set((state) => ({ visibleWidgets: state.visibleWidgets.includes(widgetId) ? state.visibleWidgets.filter((w) => w !== widgetId) : [...state.visibleWidgets, widgetId] })),
  addCustomImage: (image) => set((state) => (state.customImages.includes(image) ? {} : { customImages: [...state.customImages, image] })),
  deleteCustomImage: (image) => set((state) => ({ customImages: state.customImages.filter((img) => img !== image) })),
});
