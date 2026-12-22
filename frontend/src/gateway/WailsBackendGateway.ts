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
    const gateway = this;
    return {
      get app(): any { return gateway.app; },
      get runtime(): any { return gateway.runtime; },
      emitEvent(eventName: string, ...args: any[]): void {
        gateway.emitEvent(eventName, ...args);
      },
      writeLog(category: string, level: string, message: string): Promise<boolean> {
        return gateway.writeLog(category, level, message);
      },
    };
  }

  // --- Project Operations ---
  async getProjects(): Promise<ProjectItem[]> { return wailsProjectOps.getProjects(this.context()); }
  async saveProject(name: string, content: string): Promise<number> { return wailsProjectOps.saveProject(this.context(), name, content); }
  async loadProject(id: number): Promise<ProjectItem | null> { return wailsProjectOps.loadProject(this.context(), id); }
  async deleteProject(id: number): Promise<boolean> { return wailsProjectOps.deleteProject(this.context(), id); }
  async updateProject(id: number, content: string): Promise<boolean> { return wailsProjectOps.updateProject(this.context(), id, content); }
  async exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean> {
    return wailsProjectOps.exportProjectFile(this.context(), projectName, canvasContent, yamlContent);
  }
  async importProjectFile(): Promise<string> { return wailsProjectOps.importProjectFile(this.context()); }
  async fileExists(filePath: string): Promise<boolean> { return wailsProjectOps.fileExists(this.context(), filePath); }
  async openFileFolder(filePath: string): Promise<boolean> { return wailsProjectOps.openFileFolder(this.context(), filePath); }

  // --- Autosave & Settings Operations ---
  async getAutosaveProfiles(): Promise<AutosaveItem[]> { return wailsProjectOps.getAutosaveProfiles(this.context()); }
  async clearAllAutosaves(): Promise<boolean> { return wailsProjectOps.clearAllAutosaves(this.context()); }
  async getSetting(key: string): Promise<string> { return wailsProjectOps.getSetting(this.context(), key); }
  async saveSetting(key: string, value: string): Promise<boolean> { return wailsProjectOps.saveSetting(this.context(), key, value); }

  // --- Internet Profiles ---
  async getInternetProfiles(): Promise<InternetProfileItem[]> { return wailsProjectOps.getInternetProfiles(this.context()); }
  async saveInternetProfile(name: string, profileJson: string): Promise<boolean> { return wailsProjectOps.saveInternetProfile(this.context(), name, profileJson); }
  async deleteInternetProfile(name: string): Promise<boolean> { return wailsProjectOps.deleteInternetProfile(this.context(), name); }

  // --- History Operations ---
  async getHistoryLogs(): Promise<HistoryItem[]> { return wailsHistoryOps.getHistoryLogs(this.context()); }
  async getCurrentHistoryIndex(): Promise<number> { return wailsHistoryOps.getCurrentHistoryIndex(this.context()); }
  async pushHistory(stateJson: string): Promise<void> { return wailsHistoryOps.pushHistory(this.context(), stateJson); }
  async jumpToHistory(index: number): Promise<string> { return wailsHistoryOps.jumpToHistory(this.context(), index); }
  async undo(): Promise<string | null> { return wailsHistoryOps.undo(this.context()); }
  async redo(): Promise<string | null> { return wailsHistoryOps.redo(this.context()); }

  // --- Window Operations ---
  async minimizeWindow(): Promise<void> { return wailsWindowOps.minimizeWindow(this.context()); }
  async maximizeWindow(): Promise<void> { return wailsWindowOps.maximizeWindow(this.context()); }
  async closeWindow(): Promise<void> { return wailsWindowOps.closeWindow(this.context()); }
  async calculateAppHeight(screenHeight: number): Promise<number> { return wailsWindowOps.calculateAppHeight(this.context(), screenHeight); }
  async getTargetScreen(screens: any[]): Promise<any> { return wailsWindowOps.getTargetScreen(this.context(), screens); }
  async getTargetScreenHeight(screens: any[]): Promise<number | boolean> { return wailsWindowOps.getTargetScreenHeight(this.context(), screens); }
  async openSimulationWindow(): Promise<boolean> { return wailsChildWindowOps.openSimulationWindow(this.context()); }
  async openDevTools(): Promise<void> { return wailsChildWindowOps.openDevTools(this.context()); }
  async closeSimulationWindow(): Promise<boolean> { return wailsChildWindowOps.closeSimulationWindow(this.context()); }
  async openSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return wailsChildWindowOps.openSidebarWindow(this.context(), side); }
  async closeSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return wailsChildWindowOps.closeSidebarWindow(this.context(), side); }
  async openTerminalWindow(): Promise<boolean> { return wailsChildWindowOps.openTerminalWindow(this.context()); }
  async closeTerminalWindow(): Promise<boolean> { return wailsChildWindowOps.closeTerminalWindow(this.context()); }

  // --- Simulation Broker Operations ---
  async startSimulation(speed: number = 1): Promise<boolean> { return wailsSimulationOps.startSimulation(this.context(), speed); }
  async pauseSimulation(): Promise<boolean> { return wailsSimulationOps.pauseSimulation(this.context()); }
  async resumeSimulation(): Promise<boolean> { return wailsSimulationOps.resumeSimulation(this.context()); }
  async stopSimulation(): Promise<boolean> { return wailsSimulationOps.stopSimulation(this.context()); }
  async setSimulationSpeed(speed: number): Promise<boolean> { return wailsSimulationOps.setSimulationSpeed(this.context(), speed); }
  async broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean> { return wailsSimulationOps.broadcastSimulationSnapshot(this.context(), snapshotJson); }
  async getSimulationSnapshot(): Promise<string> { return wailsSimulationOps.getSimulationSnapshot(this.context()); }

  // --- Logging Operations ---
  async writeLog(category: string, level: string, message: string): Promise<boolean> { return wailsLoggingOps.writeLog(this.context(), category, level, message); }
  async writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean> {
    return wailsLoggingOps.writeLogFields(this.context(), category, level, message, fields);
  }
  async openLogFile(filePath?: string): Promise<boolean> { return wailsLoggingOps.openLogFile(this.context(), filePath); }
  async getLogStorageInfo(): Promise<LogStorageInfo> { return wailsLoggingOps.getLogStorageInfo(this.context()); }
  async setLogRetentionDays(days: number): Promise<boolean> { return wailsLoggingOps.setLogRetentionDays(this.context(), days); }
  async setLogMaxTotalBytes(bytes: number): Promise<boolean> { return wailsLoggingOps.setLogMaxTotalBytes(this.context(), bytes); }
  async purgeAllLogs(): Promise<number> { return wailsLoggingOps.purgeAllLogs(this.context()); }

  // --- System & Updates ---
  async getSystemInfo(): Promise<SystemInfoData> { return wailsSystemOps.getSystemInfo(this.context()); }
  async getSystemResources(): Promise<SystemResourceInfo> { return wailsSystemOps.getSystemResources(this.context()); }
  async checkForUpdates(currentVersion: string): Promise<UpdateInfoData> {
    if (typeof this.app?.CheckForUpdates === 'function') {
      return this.app.CheckForUpdates(currentVersion);
    }
    return this.createDefaultUpdateInfo(currentVersion);
  }
  async greet(name: string): Promise<string> { return wailsSystemOps.greet(this.context(), name); }
  async setInitialFile(filePath: string): Promise<void> { return wailsSystemOps.setInitialFile(this.context(), filePath); }

  // --- DockerHub & YAML Operations ---
  async generateYaml(nodesJson: string, edgesJson: string): Promise<string> {
    return this.generateYamlClientSideFallback(nodesJson, edgesJson);
  }
  async fetchDockerHubPopular(): Promise<string> { return wailsSystemOps.fetchDockerHubPopular(this.context()); }
  async fetchDockerHubTags(imageName: string): Promise<string> { return wailsSystemOps.fetchDockerHubTags(this.context(), imageName); }
  async searchDockerHub(query: string): Promise<string> { return wailsSystemOps.searchDockerHub(this.context(), query); }

  // --- Runtime Event Handling ---
  onEvent(eventName: string, callback: (...args: any[]) => void): () => void { return wailsEventOps.onEvent(this.context(), eventName, callback); }
  emitEvent(eventName: string, ...args: any[]): void { return wailsEventOps.emitEvent(this.context(), eventName, ...args); }
}
