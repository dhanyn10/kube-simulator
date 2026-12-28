import type { CombinedProfile, TrafficWeightProfile } from '@/types';

/** A saved project entry returned by the backend. */
export interface ProjectItem {
  id: number;
  name: string;
  content: string;
  createdAt?: number;
  updatedAt?: number;
}

/** An autosave snapshot returned by the backend. */
export interface AutosaveItem {
  key: string;
  timestamp: number;
  location: string;
}

/** A single history entry for undo/redo persistence. */
export interface HistoryItem {
  index: number;
  actionName: string;
  timestamp: number;
}

/** A saved internet traffic profile. */
export interface InternetProfileItem {
  name: string;
  hourly?: Record<string, number>;
  daily?: Record<string, number>;
  timestamp?: number;
}

/** System resource utilization reported by the backend. */
export interface SystemResourceInfo {
  cpuCores?: number;
  cpuUsage?: number;
  totalMemoryGB?: number;
  freeMemoryGB?: number;
  [key: string]: any;
}

/** Disk usage and retention limits for managed log files. */
export interface LogStorageInfo {
  retainedBytes: number;
  maxTotalBytes: number;
  ceilingBytes: number;
  retentionDays: number;
  logDirectory: string;
}

/** Optional structured metadata attached to an audit log entry. */
export interface LogFields {
  /** Stable unique identifier for the event. */
  id?: string;
  /** Identity that triggered the event. */
  actor?: string;
  /** Affected canvas node id. */
  resourceId?: string;
  /** Outcome for command events (e.g. "success" or "failure"). */
  status?: string;
}

/** System and runtime information reported by the backend. */
export interface SystemInfoData {
  os: string;
  arch: string;
  goVersion: string;
  version: string;
  [key: string]: string;
}

/** Update availability information reported by the backend. */
export interface UpdateInfoData {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  releaseNotes?: string;
  publishedAt?: string;
  isPrerelease: boolean;
}

/**
 * Backend Gateway Port interface (Clean Architecture).
 * Abstracts communication between the React frontend and Go backend.
 * Provides canonical camelCase methods alongside PascalCase aliases
 * for 100% parity with Wails IPC bindings.
 */
export interface IBackendGateway {
  // Project operations
  getProjects(): Promise<ProjectItem[]>;
  saveProject(name: string, content: string): Promise<number>;
  loadProject(id: number): Promise<ProjectItem | null>;
  deleteProject(id: number): Promise<boolean>;
  updateProject(id: number, content: string): Promise<boolean>;
  exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean>;
  importProjectFile(): Promise<string>;
  fileExists(filePath: string): Promise<boolean>;
  openFileFolder(filePath: string): Promise<boolean>;

  // Autosave & Settings operations
  getAutosaveProfiles(): Promise<AutosaveItem[]>;
  clearAllAutosaves(): Promise<boolean>;
  getSetting(key: string): Promise<string>;
  saveSetting(key: string, value: string): Promise<boolean>;

  // Internet profiles
  getInternetProfiles(): Promise<InternetProfileItem[]>;
  saveInternetProfile(name: string, profileJson: string): Promise<boolean>;
  deleteInternetProfile(name: string): Promise<boolean>;

  // Traffic weight profiles
  getTrafficWeightProfiles(): Promise<TrafficWeightProfile[]>;
  saveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean>;
  deleteTrafficWeightProfile(name: string): Promise<boolean>;

  // Combined traffic + weight profiles
  getCombinedProfiles(): Promise<CombinedProfile[]>;
  saveCombinedProfile(name: string, profileJson: string): Promise<boolean>;
  deleteCombinedProfile(name: string): Promise<boolean>;

  // History & Database operations
  getHistoryLogs(): Promise<HistoryItem[]>;
  getCurrentHistoryIndex(): Promise<number>;
  pushHistory(stateJson: string): Promise<void>;
  jumpToHistory(index: number): Promise<string>;
  undo(): Promise<string | null>;
  redo(): Promise<string | null>;

  // Window operations
  minimizeWindow(): Promise<void>;
  maximizeWindow(): Promise<void>;
  closeWindow(): Promise<void>;
  openSimulationWindow(): Promise<boolean>;
  closeSimulationWindow(): Promise<boolean>;
  openDevTools(): Promise<void>;
  openSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  closeSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  openTerminalWindow(): Promise<boolean>;
  closeTerminalWindow(): Promise<boolean>;
  openTrafficProfileWindow(): Promise<boolean>;
  closeTrafficProfileWindow(): Promise<boolean>;
  calculateAppHeight(screenHeight: number): Promise<number>;
  getTargetScreen(screens: any[]): Promise<any>;
  getTargetScreenHeight(screens: any[]): Promise<number | boolean>;

  // Simulation broker operations
  startSimulation(speed?: number): Promise<boolean>;
  pauseSimulation(): Promise<boolean>;
  resumeSimulation(): Promise<boolean>;
  stopSimulation(): Promise<boolean>;
  setSimulationSpeed(speed: number): Promise<boolean>;
  broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean>;
  getSimulationSnapshot(): Promise<string>;
  recordSimulationMetricBatch(batchJson: string): Promise<boolean>;
  flushSimulationMetricHistory(): Promise<boolean>;
  getSimulationMetricHistory(runId: string, limit?: number): Promise<string>;
  querySimulationMetricHistory(queryJson: string): Promise<string>;
  clearSimulationMetricHistory(): Promise<boolean>;

  // Logging & diagnostics
  writeLog(category: string, level: string, message: string): Promise<boolean>;
  writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean>;
  openLogFile(filePath?: string): Promise<boolean>;
  getLogStorageInfo(): Promise<LogStorageInfo>;
  setLogRetentionDays(days: number): Promise<boolean>;
  setLogMaxTotalBytes(bytes: number): Promise<boolean>;
  purgeAllLogs(): Promise<number>;

  // System & Updates
  getSystemInfo(): Promise<SystemInfoData>;
  getSystemResources(): Promise<SystemResourceInfo>;
  checkForUpdates(currentVersion: string): Promise<UpdateInfoData>;
  greet(name: string): Promise<string>;
  setInitialFile(filePath: string): Promise<void>;

  // DockerHub & YAML operations
  generateYaml(nodesJson: string, edgesJson: string): Promise<string>;
  fetchDockerHubPopular(): Promise<string>;
  fetchDockerHubTags(imageName: string): Promise<string>;
  searchDockerHub(query: string): Promise<string>;

  // Runtime event handling
  onEvent(eventName: string, callback: (...args: any[]) => void): () => void;
  emitEvent(eventName: string, ...args: any[]): void;

  // --- PascalCase Parity Aliases ---
  CalculateAppHeight(screenHeight: number): Promise<number>;
  CheckForUpdates(currentVersion: string): Promise<UpdateInfoData>;
  ClearAllAutosaves(): Promise<boolean>;
  CloseSimulationWindow(): Promise<boolean>;
  OpenSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  CloseSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  OpenTerminalWindow(): Promise<boolean>;
  CloseTerminalWindow(): Promise<boolean>;
  OpenTrafficProfileWindow(): Promise<boolean>;
  CloseTrafficProfileWindow(): Promise<boolean>;
  CloseWindow(): Promise<void>;
  DeleteCombinedProfile(name: string): Promise<boolean>;
  DeleteInternetProfile(name: string): Promise<boolean>;
  DeleteTrafficWeightProfile(name: string): Promise<boolean>;
  DeleteProject(id: number): Promise<boolean>;
  ExportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean>;
  FetchDockerHubPopular(): Promise<string>;
  FetchDockerHubTags(imageName: string): Promise<string>;
  FileExists(filePath: string): Promise<boolean>;
  GetAutosaveProfiles(): Promise<AutosaveItem[]>;
  GetCurrentHistoryIndex(): Promise<number>;
  GetHistoryLogs(): Promise<HistoryItem[]>;
  GetCombinedProfiles(): Promise<CombinedProfile[]>;
  GetInternetProfiles(): Promise<InternetProfileItem[]>;
  GetTrafficWeightProfiles(): Promise<TrafficWeightProfile[]>;
  GetProjects(): Promise<ProjectItem[]>;
  GetSetting(key: string): Promise<string>;
  GetSystemInfo(): Promise<SystemInfoData>;
  GetSystemResources(): Promise<SystemResourceInfo>;
  GetTargetScreen(screens: any[]): Promise<any>;
  GetTargetScreenHeight(screens: any[]): Promise<number | boolean>;
  Greet(name: string): Promise<string>;
  ImportProjectFile(): Promise<string>;
  JumpToHistory(index: number): Promise<string>;
  LoadProject(id: number): Promise<ProjectItem | null>;
  MaximizeWindow(): Promise<void>;
  MinimizeWindow(): Promise<void>;
  OpenFileFolder(filePath: string): Promise<boolean>;
  OpenLogFile(filePath?: string): Promise<boolean>;
  OpenSimulationWindow(): Promise<boolean>;
  PushHistory(stateJson: string): Promise<void>;
  Redo(): Promise<string | null>;
  SaveCombinedProfile(name: string, profileJson: string): Promise<boolean>;
  SaveInternetProfile(name: string, profileJson: string): Promise<boolean>;
  SaveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean>;
  SaveProject(name: string, content: string): Promise<number>;
  SaveSetting(key: string, value: string): Promise<boolean>;
  SearchDockerHub(query: string): Promise<string>;
  SetInitialFile(filePath: string): Promise<void>;
  SetSimulationSpeed(speed: number): Promise<boolean>;
  StartSimulation(speed?: number): Promise<boolean>;
  PauseSimulation(): Promise<boolean>;
  ResumeSimulation(): Promise<boolean>;
  StopSimulation(): Promise<boolean>;
  BroadcastSimulationSnapshot(snapshotJson: string): Promise<boolean>;
  GetSimulationSnapshot(): Promise<string>;
  RecordSimulationMetricBatch(batchJson: string): Promise<boolean>;
  FlushSimulationMetricHistory(): Promise<boolean>;
  GetSimulationMetricHistory(runId: string, limit?: number): Promise<string>;
  QuerySimulationMetricHistory(queryJson: string): Promise<string>;
  ClearSimulationMetricHistory(): Promise<boolean>;
  Undo(): Promise<string | null>;
  UpdateProject(id: number, content: string): Promise<boolean>;
  WriteLog(category: string, level: string, message: string): Promise<boolean>;
  WriteLogFields(category: string, level: string, message: string, id: string, actor: string, resourceId: string, status: string): Promise<boolean>;
  GetLogStorageInfo(): Promise<LogStorageInfo>;
  SetLogRetentionDays(days: number): Promise<boolean>;
  SetLogMaxTotalBytes(bytes: number): Promise<boolean>;
  PurgeAllLogs(): Promise<number>;
}
