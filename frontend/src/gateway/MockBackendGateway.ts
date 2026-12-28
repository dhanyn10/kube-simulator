import {
  ProjectItem,
  AutosaveItem,
  HistoryItem,
  InternetProfileItem,
  SystemInfoData,
  SystemResourceInfo,
  UpdateInfoData,
  LogStorageInfo,
  LogFields,
} from './IBackendGateway';
import { BaseBackendGateway } from './BaseBackendGateway';
import { mockProjectOps } from './mockProjectOps';
import { mockHistoryOps } from './mockHistoryOps';
import { mockWindowOps } from './mockWindowOps';
import {
  createMockSimulationState,
  MockSimulationState,
  mockSimulationOps,
} from './mockSimulationOps';
import { mockLoggingOps } from './mockLoggingOps';
import { mockSystemOps } from './mockSystemOps';
import type { CombinedProfile, TrafficWeightProfile } from '@/types';

/**
 * In-memory Mock Adapter for IBackendGateway.
 * Used for deterministic unit testing and browser preview environments.
 */
export class MockBackendGateway extends BaseBackendGateway {
  public readonly projects: Map<number, ProjectItem> = new Map();
  public readonly settings: Map<string, string> = new Map();
  public autosaves: AutosaveItem[] = [];
  public readonly internetProfiles: Map<string, InternetProfileItem> = new Map();
  public readonly trafficWeightProfiles: Map<string, TrafficWeightProfile> = new Map();
  public readonly combinedProfiles: Map<string, CombinedProfile> = new Map();
  public readonly historyLogs: HistoryItem[] = [];
  public readonly historySnapshots: string[] = [];
  public currentHistoryIndex: number = -1;
  public readonly loggedMessages: Array<{ category: string; level: string; message: string; fields?: LogFields }> = [];
  public windowState: 'normal' | 'minimized' | 'maximized' | 'closed' = 'normal';
  public initialFile: string = '';
  private readonly eventListeners: Map<string, Set<(...args: any[]) => void>> = new Map();
  private readonly simulationState: MockSimulationState = createMockSimulationState();

  // --- Project Operations ---
  getProjects(): Promise<ProjectItem[]> { return Promise.resolve(mockProjectOps.getProjects(this)); }
  saveProject(name: string, content: string): Promise<number> { return Promise.resolve(mockProjectOps.saveProject(this, name, content)); }
  loadProject(id: number): Promise<ProjectItem | null> { return Promise.resolve(mockProjectOps.loadProject(this, id)); }
  deleteProject(id: number): Promise<boolean> { return Promise.resolve(mockProjectOps.deleteProject(this, id)); }
  updateProject(id: number, content: string): Promise<boolean> { return Promise.resolve(mockProjectOps.updateProject(this, id, content)); }
  exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean> {
    return Promise.resolve(mockProjectOps.exportProjectFile(this, projectName, canvasContent, yamlContent));
  }
  importProjectFile(): Promise<string> { return Promise.resolve(mockProjectOps.importProjectFile(this)); }
  fileExists(filePath: string): Promise<boolean> { return Promise.resolve(mockProjectOps.fileExists(this, filePath)); }
  openFileFolder(filePath: string): Promise<boolean> { return Promise.resolve(mockProjectOps.openFileFolder(this, filePath)); }

  // --- Autosave & Settings Operations ---
  getAutosaveProfiles(): Promise<AutosaveItem[]> { return Promise.resolve(mockProjectOps.getAutosaveProfiles(this)); }
  clearAllAutosaves(): Promise<boolean> { return Promise.resolve(mockProjectOps.clearAllAutosaves(this)); }
  getSetting(key: string): Promise<string> { return Promise.resolve(mockProjectOps.getSetting(this, key)); }
  saveSetting(key: string, value: string): Promise<boolean> { return Promise.resolve(mockProjectOps.saveSetting(this, key, value)); }

  // --- Internet Profiles ---
  getInternetProfiles(): Promise<InternetProfileItem[]> { return Promise.resolve(mockProjectOps.getInternetProfiles(this)); }
  saveInternetProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(mockProjectOps.saveInternetProfile(this, name, profileJson)); }
  deleteInternetProfile(name: string): Promise<boolean> { return Promise.resolve(mockProjectOps.deleteInternetProfile(this, name)); }

  // --- Traffic Weight Profiles ---
  getTrafficWeightProfiles(): Promise<TrafficWeightProfile[]> { return Promise.resolve(mockProjectOps.getTrafficWeightProfiles(this)); }
  saveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(mockProjectOps.saveTrafficWeightProfile(this, name, profileJson)); }
  deleteTrafficWeightProfile(name: string): Promise<boolean> { return Promise.resolve(mockProjectOps.deleteTrafficWeightProfile(this, name)); }

  // --- Combined Profiles ---
  getCombinedProfiles(): Promise<CombinedProfile[]> { return Promise.resolve(mockProjectOps.getCombinedProfiles(this)); }
  saveCombinedProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(mockProjectOps.saveCombinedProfile(this, name, profileJson)); }
  deleteCombinedProfile(name: string): Promise<boolean> { return Promise.resolve(mockProjectOps.deleteCombinedProfile(this, name)); }

  // --- History Operations ---
  getHistoryLogs(): Promise<HistoryItem[]> { return Promise.resolve(mockHistoryOps.getHistoryLogs(this)); }
  getCurrentHistoryIndex(): Promise<number> { return Promise.resolve(mockHistoryOps.getCurrentHistoryIndex(this)); }
  pushHistory(stateJson: string): Promise<void> { return Promise.resolve(mockHistoryOps.pushHistory(this, stateJson)); }
  jumpToHistory(index: number): Promise<string> { return Promise.resolve(mockHistoryOps.jumpToHistory(this, index)); }
  undo(): Promise<string | null> { return Promise.resolve(mockHistoryOps.undo(this)); }
  redo(): Promise<string | null> { return Promise.resolve(mockHistoryOps.redo(this)); }

  // --- Window Operations ---
  minimizeWindow(): Promise<void> { return Promise.resolve(mockWindowOps.minimizeWindow(this)); }
  maximizeWindow(): Promise<void> { return Promise.resolve(mockWindowOps.maximizeWindow(this)); }
  closeWindow(): Promise<void> { return Promise.resolve(mockWindowOps.closeWindow(this)); }
  calculateAppHeight(screenHeight: number): Promise<number> { return Promise.resolve(mockWindowOps.calculateAppHeight(this, screenHeight)); }
  getTargetScreen(screens: any[]): Promise<any> { return Promise.resolve(mockWindowOps.getTargetScreen(this, screens)); }
  getTargetScreenHeight(screens: any[]): Promise<number | boolean> { return Promise.resolve(mockWindowOps.getTargetScreenHeight(this, screens)); }
  openSimulationWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.openSimulationWindow(this)); }
  openDevTools(): Promise<void> { return mockWindowOps.openDevTools(this); }
  closeSimulationWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.closeSimulationWindow(this)); }
  openSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return Promise.resolve(mockWindowOps.openSidebarWindow(this, side)); }
  closeSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return Promise.resolve(mockWindowOps.closeSidebarWindow(this, side)); }
  openTerminalWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.openTerminalWindow(this)); }
  closeTerminalWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.closeTerminalWindow(this)); }
  openTrafficProfileWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.openTrafficProfileWindow(this)); }
  closeTrafficProfileWindow(): Promise<boolean> { return Promise.resolve(mockWindowOps.closeTrafficProfileWindow(this)); }

  // --- Simulation Operations ---
  startSimulation(speed: number = 1): Promise<boolean> { return Promise.resolve(mockSimulationOps.startSimulation(this.simulationState, this, speed)); }
  pauseSimulation(): Promise<boolean> { return Promise.resolve(mockSimulationOps.pauseSimulation(this.simulationState, this)); }
  resumeSimulation(): Promise<boolean> { return Promise.resolve(mockSimulationOps.resumeSimulation(this.simulationState, this)); }
  stopSimulation(): Promise<boolean> { return Promise.resolve(mockSimulationOps.stopSimulation(this.simulationState, this)); }
  setSimulationSpeed(speed: number): Promise<boolean> { return Promise.resolve(mockSimulationOps.setSimulationSpeed(this.simulationState, this, speed)); }
  broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean> { return Promise.resolve(mockSimulationOps.broadcastSimulationSnapshot(this.simulationState, this, snapshotJson)); }
  getSimulationSnapshot(): Promise<string> { return Promise.resolve(mockSimulationOps.getSimulationSnapshot(this.simulationState)); }
  recordSimulationMetricBatch(batchJson: string): Promise<boolean> { return Promise.resolve(mockSimulationOps.recordSimulationMetricBatch(this.simulationState, batchJson)); }
  flushSimulationMetricHistory(): Promise<boolean> { return Promise.resolve(mockSimulationOps.flushSimulationMetricHistory()); }
  getSimulationMetricHistory(runId: string, limit?: number): Promise<string> { return Promise.resolve(mockSimulationOps.getSimulationMetricHistory(this.simulationState, runId, limit)); }
  querySimulationMetricHistory(queryJson: string): Promise<string> { return Promise.resolve(mockSimulationOps.querySimulationMetricHistory(this.simulationState, queryJson)); }
  clearSimulationMetricHistory(): Promise<boolean> { return Promise.resolve(mockSimulationOps.clearSimulationMetricHistory(this.simulationState)); }

  // --- Logging Operations ---
  writeLog(category: string, level: string, message: string): Promise<boolean> { return Promise.resolve(mockLoggingOps.writeLog(this, category, level, message)); }
  writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean> {
    return Promise.resolve(mockLoggingOps.writeLogFields(this, category, level, message, fields));
  }
  openLogFile(filePath?: string): Promise<boolean> { return Promise.resolve(mockLoggingOps.openLogFile(this, filePath)); }
  getLogStorageInfo(): Promise<LogStorageInfo> { return Promise.resolve(mockLoggingOps.getLogStorageInfo(this)); }
  setLogRetentionDays(days: number): Promise<boolean> { return Promise.resolve(mockLoggingOps.setLogRetentionDays(this, days)); }
  setLogMaxTotalBytes(bytes: number): Promise<boolean> { return Promise.resolve(mockLoggingOps.setLogMaxTotalBytes(this, bytes)); }
  purgeAllLogs(): Promise<number> { return Promise.resolve(mockLoggingOps.purgeAllLogs(this)); }

  // --- System & Updates ---
  getSystemInfo(): Promise<SystemInfoData> { return Promise.resolve(mockSystemOps.getSystemInfo(this)); }
  getSystemResources(): Promise<SystemResourceInfo> { return Promise.resolve(mockSystemOps.getSystemResources(this)); }
  checkForUpdates(currentVersion: string): Promise<UpdateInfoData> { return Promise.resolve(this.createDefaultUpdateInfo(currentVersion)); }
  greet(name: string): Promise<string> { return Promise.resolve(mockSystemOps.greet(this, name)); }
  setInitialFile(filePath: string): Promise<void> { return Promise.resolve(mockSystemOps.setInitialFile(this, filePath)); }

  // --- DockerHub & YAML Operations ---
  generateYaml(nodesJson: string, edgesJson: string): Promise<string> { return Promise.resolve(this.generateYamlClientSideFallback(nodesJson, edgesJson)); }
  fetchDockerHubPopular(): Promise<string> { return Promise.resolve(mockSystemOps.fetchDockerHubPopular(this)); }
  fetchDockerHubTags(imageName: string): Promise<string> { return Promise.resolve(mockSystemOps.fetchDockerHubTags(this, imageName)); }
  searchDockerHub(query: string): Promise<string> { return Promise.resolve(mockSystemOps.searchDockerHub(this, query)); }

  // --- Runtime Event Handling ---
  onEvent(eventName: string, callback: (...args: any[]) => void): () => void {
    if (!this.eventListeners.has(eventName)) {
      this.eventListeners.set(eventName, new Set());
    }
    const set = this.eventListeners.get(eventName)!;
    set.add(callback);

    return () => {
      set.delete(callback);
    };
  }

  emitEvent(eventName: string, ...args: any[]): void {
    const set = this.eventListeners.get(eventName);
    if (set) {
      set.forEach((cb) => {
        cb(...args);
      });
    }
  }
}
