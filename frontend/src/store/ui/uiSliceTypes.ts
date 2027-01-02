/** Public UI slice contract composed from the focused UI sub-slices. */

import {
  K8sConfigMapItem,
  K8sRoleItem,
  K8sHpaItem,
  K8sVpaItem,
  K8sResourceLimitItem,
  K8sResourceType,
  K8sSecretItem,
  KubeIAMUser,
  type CommandHistoryEntry,
  type TerminalCommandStatus,
} from '@/types';
import type { UiSimulationSlice } from './uiSimulationSliceTypes';

/** Supported minimap anchor positions. */
export type MiniMapPosition = 'bottom-right' | 'bottom-left' | 'top-right';

/** Canvas card text density mode. */
export type CardDensity = 'compact' | 'normal';

/** Public UI state and actions exposed through the flow store. */
export interface UiSlice extends UiSimulationSlice {
  colorMode: 'dark' | 'light';
  cardDensity: CardDensity;
  setCardDensity: (density: CardDensity) => void;
  /** Global canvas Secret card toggle; when false secret values are masked. */
  showSecretValues: boolean;
  setShowSecretValues: (show: boolean) => void;
  minimapPosition: MiniMapPosition;
  setMinimapPosition: (position: MiniMapPosition) => void;
  roleModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setRoleModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  configMapModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setConfigMapModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  secretModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setSecretModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  hpaModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setHpaModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  vpaModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setVpaModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  resourceLimitModalTargetNode: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null;
  setResourceLimitModalTargetNode: (target: { id: string; label: string; initialItem?: any; initialViewMode?: 'form' | 'list' } | null) => void;
  activeOverviewModal: K8sResourceType | null;
  setActiveOverviewModal: (type: K8sResourceType | null) => void;
  savedConfigMaps: K8sConfigMapItem[];
  setSavedConfigMaps: (configMaps: K8sConfigMapItem[]) => void;
  addOrUpdateSavedConfigMap: (cm: K8sConfigMapItem) => void;
  deleteSavedConfigMap: (cmId: string) => void;
  savedSecrets: K8sSecretItem[];
  setSavedSecrets: (secrets: K8sSecretItem[]) => void;
  addOrUpdateSavedSecret: (sec: K8sSecretItem) => void;
  deleteSavedSecret: (secId: string) => void;
  savedRoles: K8sRoleItem[];
  setSavedRoles: (roles: K8sRoleItem[]) => void;
  addOrUpdateSavedRole: (role: K8sRoleItem) => void;
  deleteSavedRole: (roleId: string) => void;
  savedHpas: K8sHpaItem[];
  setSavedHpas: (hpas: K8sHpaItem[]) => void;
  addOrUpdateSavedHpa: (hpa: K8sHpaItem) => void;
  deleteSavedHpa: (hpaId: string) => void;
  savedVpas: K8sVpaItem[];
  setSavedVpas: (vpas: K8sVpaItem[]) => void;
  addOrUpdateSavedVpa: (vpa: K8sVpaItem) => void;
  deleteSavedVpa: (vpaId: string) => void;
  savedResourceLimits: K8sResourceLimitItem[];
  setSavedResourceLimits: (limits: K8sResourceLimitItem[]) => void;
  addOrUpdateSavedResourceLimit: (limit: K8sResourceLimitItem) => void;
  deleteSavedResourceLimit: (limitId: string) => void;

  // Active K8s Identity state & actions
  activeIdentity: string;
  setActiveIdentity: (identity: string) => void;

  // Internet Profile Modal state & actions
  isInternetProfileModalOpen: boolean;
  setInternetProfileModalOpen: (open: boolean) => void;
  isInternetProfileModalDetached: boolean;
  setInternetProfileModalDetached: (detached: boolean) => void;
  internetProfileTargetId: string | null;
  setInternetProfileTargetId: (id: string | null) => void;

  // Kube IAM Modal state & actions
  isKubeIamModalOpen: boolean;
  setKubeIamModalOpen: (open: boolean) => void;
  iamUsers: KubeIAMUser[];
  addIamUser: (user: Omit<KubeIAMUser, 'id' | 'createdAt'>) => void;
  updateIamUser: (id: string, updated: Partial<Omit<KubeIAMUser, 'id' | 'createdAt'>>) => void;
  deleteIamUser: (id: string) => void;

  // Cluster Worker Nodes configuration state
  clusterWorkerCount: number;
  setClusterWorkerCount: (count: number) => void;
  isWorkerBudgetModalOpen: boolean;
  setWorkerBudgetModalOpen: (open: boolean) => void;

  isHistoryViewOpen: boolean;
  setHistoryViewOpen: (open: boolean) => void;
  historyLogs: any[];
  currentHistoryIndex: number | null;
  isHistoryLoading: boolean;
  fetchHistoryLogs: () => Promise<void>;
  draggingSidebarItem: K8sResourceType | null;
  isAutosaveEnabled: boolean;
  isAutofocusEnabled: boolean;
  isTerminalAutoOpenOnPlay: boolean;
  setTerminalAutoOpenOnPlay: (open: boolean) => void;
  toggleTerminalAutoOpenOnPlay: () => void;
  /** Minimum gap (ms) between identical synthetic log lines in the UI feed. */
  syntheticLogThrottleMs: number;
  setSyntheticLogThrottleMs: (ms: number) => void;
  isSidebarVisible: boolean;
  isRightSidebarVisible: boolean;
  isSidebarDetached: boolean;
  isRightSidebarDetached: boolean;
  isMonitoringOpen: boolean;
  isMonitoringDetached: boolean;
  globalEdgeColor: string;
  globalEdgeErrorColor: string;
  systemResources: { cpuCores: number, totalMemoryGB: number, freeMemoryGB: number, cpuUsage: number } | null;
  visibleWidgets: string[];
  customImages: string[];
  canvasBgVariant: 'dots' | 'lines' | 'cross';
  canvasBgColor: string;
  canvasBgOpacity: number;
  canvasGridSize: number;
  canvasControlVisibility: Record<string, boolean>;

  // Update check & admin state
  appVersion: string;
  setAppVersion: (version: string) => void;
  simulatedUpdateInfo: { latestVersion: string; releaseUrl: string } | null;
  simulatedCurrentVersion: string | null;
  isAdminAuthenticated: boolean;
  isAwaitingAdminPassword?: boolean;
  adminLoginAttempts: number;
  setSimulatedUpdateInfo: (info: { latestVersion: string; releaseUrl: string } | null) => void;
  setSimulatedCurrentVersion: (version: string | null) => void;
  setIsAdminAuthenticated: (isAdmin: boolean) => void;

  // Terminal state & actions
  isTerminalOpen: boolean;
  isTerminalDetached: boolean;
  setTerminalDetached: (detached: boolean) => void;
  terminalActiveTab: 'activity' | 'logs';
  terminalSelectedResourceId: string | null;
  terminalLogs: Record<string, string[]>;
  activityLogs: string[];
  terminalCommandHistory: CommandHistoryEntry[];
  addTerminalCommandHistoryEntry: (entry: CommandHistoryEntry) => void;
  setLatestTerminalCommandStatus: (status: TerminalCommandStatus) => void;
  hoveredAutocompletePodName: string | null;
  quickConnectTargetNodeId: string | null;
  setTerminalOpen: (open: boolean) => void;
  setTerminalActiveTab: (tab: 'activity' | 'logs') => void;
  setTerminalSelectedResourceId: (id: string | null) => void;
  setHoveredAutocompletePodName: (name: string | null) => void;
  setQuickConnectTargetNodeId: (id: string | null) => void;
  addTerminalLog: (resourceId: string, line: string) => void;
  addActivityLog: (line: string) => void;
  clearTerminalLogs: () => void;
  terminalShowAuth: boolean;
  setTerminalShowAuth: (show: boolean) => void;
  terminalShowFilterLogs: boolean;
  setTerminalShowFilterLogs: (show: boolean) => void;
  terminalShowExportLogs: boolean;
  setTerminalShowExportLogs: (show: boolean) => void;

  // Terminal Command Tree modal state & actions
  isTerminalCommandTreeModalOpen: boolean;
  setTerminalCommandTreeModalOpen: (open: boolean) => void;

  // Resource Manager modal state & actions
  isResourceManagerOpen: boolean;
  resourceManagerTargetImage: string | null;
  setResourceManagerOpen: (open: boolean, targetImage?: string | null) => void;

  // Canvas alignment guideline helper state
  alignmentGuideLines: { horizontal: number | null; vertical: number | null; snapX?: number; snapY?: number } | null;
  setAlignmentGuideLines: (lines: { horizontal: number | null; vertical: number | null; snapX?: number; snapY?: number } | null) => void;

  toggleColorMode: () => void;
  setColorMode: (mode: 'dark' | 'light') => void;
  setGlobalEdgeColors: (color: string, errorColor: string) => void;
  setDraggingSidebarItem: (item: K8sResourceType | null) => void;
  toggleAutosave: () => void;
  toggleAutofocus: () => void;
  setSidebarVisible: (visible: boolean) => void;
  setRightSidebarVisible: (visible: boolean) => void;
  setSidebarDetached: (detached: boolean) => void;
  setRightSidebarDetached: (detached: boolean) => void;
  setMonitoringOpen: (open: boolean) => void;
  setMonitoringDetached: (detached: boolean) => void;
  setSystemResources: (resources: { cpuCores: number, totalMemoryGB: number, freeMemoryGB: number, cpuUsage: number }) => void;
  toggleWidget: (widgetId: string) => void;
  addCustomImage: (image: string) => void;
  deleteCustomImage: (image: string) => void;
  setCanvasBgVariant: (variant: 'dots' | 'lines' | 'cross') => void;
  setCanvasBgColor: (color: string) => void;
  setCanvasBgOpacity: (opacity: number) => void;
  setCanvasGridSize: (size: number) => void;
  setCanvasControlVisible: (id: string, visible: boolean) => void;
  resetCanvasControlsVisibility: () => void;
  saveSettingsJson: () => void;
  loadSettingsJson: () => void;
}
