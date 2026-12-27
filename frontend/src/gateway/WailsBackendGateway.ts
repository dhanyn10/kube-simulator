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
import {
  resolveWailsAppTarget,
  resolveWailsRuntimeTarget,
  wailsApp,
} from './wailsGatewayTarget';
import { wailsProjectOps } from './wailsProjectOps';
import { wailsHistoryOps } from './wailsHistoryOps';
import { wailsWindowOps } from './wailsWindowOps';
import { wailsChildWindowOps } from './wailsChildWindowOps';
import { wailsSimulationOps } from './wailsSimulationOps';
import { wailsLoggingOps } from './wailsLoggingOps';
import { wailsSystemOps } from './wailsSystemOps';
import { wailsEventOps } from './wailsEventOps';
import type { WailsGatewayContext } from './wailsGatewayContext';
import type { CombinedProfile, TrafficWeightProfile } from '@/types';

/**
 * Concrete Wails Adapter for IBackendGateway.
 * Dynamically binds to `globalThis.go.main.App` and `globalThis.runtime`,
 * providing graceful fallbacks when executed in a pure browser or test environment.
 */
export class WailsBackendGateway extends BaseBackendGateway {
  private get app(): any {
    if (typeof globalThis !== 'undefined') {
      const g = globalThis as any;
      const directApp = g.go?.main?.App;
      const windowApp = g.window?.go?.main?.App;
      return resolveWailsAppTarget(directApp, windowApp);
    }
    return wailsApp;
  }

  private get runtime(): any {
    const g = globalThis as any;
    const directRuntime = g.runtime;
    const windowRuntime = g.window?.runtime;
    return resolveWailsRuntimeTarget(directRuntime, windowRuntime);
  }

  private context(): WailsGatewayContext {
    const getApp = (): any => this.app;
    const getRuntime = (): any => this.runtime;
    return {
      get app(): any { return getApp(); },
      get runtime(): any { return getRuntime(); },
      emitEvent: (eventName: string, ...args: any[]): void => {
        this.emitEvent(eventName, ...args);
      },
      writeLog: (category: string, level: string, message: string): Promise<boolean> =>
        this.writeLog(category, level, message),
    };
  }

  // --- Project Operations ---
  getProjects(): Promise<ProjectItem[]> { return Promise.resolve(wailsProjectOps.getProjects(this.context())); }
  saveProject(name: string, content: string): Promise<number> { return Promise.resolve(wailsProjectOps.saveProject(this.context(), name, content)); }
  loadProject(id: number): Promise<ProjectItem | null> { return Promise.resolve(wailsProjectOps.loadProject(this.context(), id)); }
  deleteProject(id: number): Promise<boolean> { return Promise.resolve(wailsProjectOps.deleteProject(this.context(), id)); }
  updateProject(id: number, content: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.updateProject(this.context(), id, content)); }
  exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean> {
    return Promise.resolve(wailsProjectOps.exportProjectFile(this.context(), projectName, canvasContent, yamlContent));
  }
  importProjectFile(): Promise<string> { return Promise.resolve(wailsProjectOps.importProjectFile(this.context())); }
  fileExists(filePath: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.fileExists(this.context(), filePath)); }
  openFileFolder(filePath: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.openFileFolder(this.context(), filePath)); }

  // --- Autosave & Settings Operations ---
  getAutosaveProfiles(): Promise<AutosaveItem[]> { return Promise.resolve(wailsProjectOps.getAutosaveProfiles(this.context())); }
  clearAllAutosaves(): Promise<boolean> { return Promise.resolve(wailsProjectOps.clearAllAutosaves(this.context())); }
  getSetting(key: string): Promise<string> { return Promise.resolve(wailsProjectOps.getSetting(this.context(), key)); }
  saveSetting(key: string, value: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.saveSetting(this.context(), key, value)); }

  // --- Internet Profiles ---
  getInternetProfiles(): Promise<InternetProfileItem[]> { return Promise.resolve(wailsProjectOps.getInternetProfiles(this.context())); }
  saveInternetProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.saveInternetProfile(this.context(), name, profileJson)); }
  deleteInternetProfile(name: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.deleteInternetProfile(this.context(), name)); }

  // --- Traffic Weight Profiles ---
  getTrafficWeightProfiles(): Promise<TrafficWeightProfile[]> { return Promise.resolve(wailsProjectOps.getTrafficWeightProfiles(this.context())); }
  saveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.saveTrafficWeightProfile(this.context(), name, profileJson)); }
  deleteTrafficWeightProfile(name: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.deleteTrafficWeightProfile(this.context(), name)); }

  // --- Combined Profiles ---
  getCombinedProfiles(): Promise<CombinedProfile[]> { return Promise.resolve(wailsProjectOps.getCombinedProfiles(this.context())); }
  saveCombinedProfile(name: string, profileJson: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.saveCombinedProfile(this.context(), name, profileJson)); }
  deleteCombinedProfile(name: string): Promise<boolean> { return Promise.resolve(wailsProjectOps.deleteCombinedProfile(this.context(), name)); }

  // --- History Operations ---
  getHistoryLogs(): Promise<HistoryItem[]> { return Promise.resolve(wailsHistoryOps.getHistoryLogs(this.context())); }
  getCurrentHistoryIndex(): Promise<number> { return Promise.resolve(wailsHistoryOps.getCurrentHistoryIndex(this.context())); }
  pushHistory(stateJson: string): Promise<void> { return Promise.resolve(wailsHistoryOps.pushHistory(this.context(), stateJson)); }
  jumpToHistory(index: number): Promise<string> { return Promise.resolve(wailsHistoryOps.jumpToHistory(this.context(), index)); }
  undo(): Promise<string | null> { return Promise.resolve(wailsHistoryOps.undo(this.context())); }
  redo(): Promise<string | null> { return Promise.resolve(wailsHistoryOps.redo(this.context())); }

  // --- Window Operations ---
  minimizeWindow(): Promise<void> { return Promise.resolve(wailsWindowOps.minimizeWindow(this.context())); }
  maximizeWindow(): Promise<void> { return Promise.resolve(wailsWindowOps.maximizeWindow(this.context())); }
  closeWindow(): Promise<void> { return Promise.resolve(wailsWindowOps.closeWindow(this.context())); }
  calculateAppHeight(screenHeight: number): Promise<number> { return Promise.resolve(wailsWindowOps.calculateAppHeight(this.context(), screenHeight)); }
  getTargetScreen(screens: any[]): Promise<any> { return Promise.resolve(wailsWindowOps.getTargetScreen(this.context(), screens)); }
  getTargetScreenHeight(screens: any[]): Promise<number | boolean> { return Promise.resolve(wailsWindowOps.getTargetScreenHeight(this.context(), screens)); }
  openSimulationWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.openSimulationWindow(this.context())); }
  openDevTools(): Promise<void> { return Promise.resolve(wailsChildWindowOps.openDevTools(this.context())); }
  closeSimulationWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.closeSimulationWindow(this.context())); }
  openSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.openSidebarWindow(this.context(), side)); }
  closeSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.closeSidebarWindow(this.context(), side)); }
  openTerminalWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.openTerminalWindow(this.context())); }
  closeTerminalWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.closeTerminalWindow(this.context())); }
  openTrafficProfileWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.openTrafficProfileWindow(this.context())); }
  closeTrafficProfileWindow(): Promise<boolean> { return Promise.resolve(wailsChildWindowOps.closeTrafficProfileWindow(this.context())); }

  // --- Simulation Broker Operations ---
  startSimulation(speed: number = 1): Promise<boolean> { return Promise.resolve(wailsSimulationOps.startSimulation(this.context(), speed)); }
  pauseSimulation(): Promise<boolean> { return Promise.resolve(wailsSimulationOps.pauseSimulation(this.context())); }
  resumeSimulation(): Promise<boolean> { return Promise.resolve(wailsSimulationOps.resumeSimulation(this.context())); }
  stopSimulation(): Promise<boolean> { return Promise.resolve(wailsSimulationOps.stopSimulation(this.context())); }
  setSimulationSpeed(speed: number): Promise<boolean> { return Promise.resolve(wailsSimulationOps.setSimulationSpeed(this.context(), speed)); }
  broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean> { return Promise.resolve(wailsSimulationOps.broadcastSimulationSnapshot(this.context(), snapshotJson)); }
  getSimulationSnapshot(): Promise<string> { return Promise.resolve(wailsSimulationOps.getSimulationSnapshot(this.context())); }
  recordSimulationMetricBatch(batchJson: string): Promise<boolean> { return Promise.resolve(wailsSimulationOps.recordSimulationMetricBatch(this.context(), batchJson)); }
  flushSimulationMetricHistory(): Promise<boolean> { return Promise.resolve(wailsSimulationOps.flushSimulationMetricHistory(this.context())); }
  getSimulationMetricHistory(runId: string, limit?: number): Promise<string> { return Promise.resolve(wailsSimulationOps.getSimulationMetricHistory(this.context(), runId, limit)); }
  querySimulationMetricHistory(queryJson: string): Promise<string> { return Promise.resolve(wailsSimulationOps.querySimulationMetricHistory(this.context(), queryJson)); }
  clearSimulationMetricHistory(): Promise<boolean> { return Promise.resolve(wailsSimulationOps.clearSimulationMetricHistory(this.context())); }

  // --- Logging Operations ---
  writeLog(category: string, level: string, message: string): Promise<boolean> { return Promise.resolve(wailsLoggingOps.writeLog(this.context(), category, level, message)); }
  writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean> {
    return Promise.resolve(wailsLoggingOps.writeLogFields(this.context(), category, level, message, fields));
  }
  openLogFile(filePath?: string): Promise<boolean> { return Promise.resolve(wailsLoggingOps.openLogFile(this.context(), filePath)); }
  getLogStorageInfo(): Promise<LogStorageInfo> { return Promise.resolve(wailsLoggingOps.getLogStorageInfo(this.context())); }
  setLogRetentionDays(days: number): Promise<boolean> { return Promise.resolve(wailsLoggingOps.setLogRetentionDays(this.context(), days)); }
  setLogMaxTotalBytes(bytes: number): Promise<boolean> { return Promise.resolve(wailsLoggingOps.setLogMaxTotalBytes(this.context(), bytes)); }
  purgeAllLogs(): Promise<number> { return Promise.resolve(wailsLoggingOps.purgeAllLogs(this.context())); }

  // --- System & Updates ---
  getSystemInfo(): Promise<SystemInfoData> { return Promise.resolve(wailsSystemOps.getSystemInfo(this.context())); }
  getSystemResources(): Promise<SystemResourceInfo> { return Promise.resolve(wailsSystemOps.getSystemResources(this.context())); }
  checkForUpdates(currentVersion: string): Promise<UpdateInfoData> {
    if (typeof this.app?.CheckForUpdates === 'function') {
      return Promise.resolve(this.app.CheckForUpdates(currentVersion));
    }
    return Promise.resolve(this.createDefaultUpdateInfo(currentVersion));
  }
  greet(name: string): Promise<string> { return Promise.resolve(wailsSystemOps.greet(this.context(), name)); }
  setInitialFile(filePath: string): Promise<void> { return Promise.resolve(wailsSystemOps.setInitialFile(this.context(), filePath)); }

  // --- DockerHub & YAML Operations ---
  generateYaml(nodesJson: string, edgesJson: string): Promise<string> {
    return Promise.resolve(this.generateYamlClientSideFallback(nodesJson, edgesJson));
  }
  fetchDockerHubPopular(): Promise<string> { return Promise.resolve(wailsSystemOps.fetchDockerHubPopular(this.context())); }
  fetchDockerHubTags(imageName: string): Promise<string> { return Promise.resolve(wailsSystemOps.fetchDockerHubTags(this.context(), imageName)); }
  searchDockerHub(query: string): Promise<string> { return Promise.resolve(wailsSystemOps.searchDockerHub(this.context(), query)); }

  // --- Runtime Event Handling ---
  onEvent(eventName: string, callback: (...args: any[]) => void): () => void { return wailsEventOps.onEvent(this.context(), eventName, callback); }
  emitEvent(eventName: string, ...args: any[]): void { return wailsEventOps.emitEvent(this.context(), eventName, ...args); }
}
