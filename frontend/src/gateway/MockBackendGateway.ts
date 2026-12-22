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

/**
 * In-memory Mock Adapter for IBackendGateway.
 * Used for deterministic unit testing and browser preview environments.
 */
export class MockBackendGateway extends BaseBackendGateway {
  public readonly projects: Map<number, ProjectItem> = new Map();
  public readonly settings: Map<string, string> = new Map();
  public autosaves: AutosaveItem[] = [];
  public readonly internetProfiles: Map<string, InternetProfileItem> = new Map();
  public readonly historyLogs: HistoryItem[] = [];
  public readonly historySnapshots: string[] = [];
  public currentHistoryIndex: number = -1;
  public readonly loggedMessages: Array<{ category: string; level: string; message: string; fields?: LogFields }> = [];
  public windowState: 'normal' | 'minimized' | 'maximized' | 'closed' = 'normal';
  public initialFile: string = '';
  private readonly eventListeners: Map<string, Set<(...args: any[]) => void>> = new Map();
  private readonly simulationState: MockSimulationState = createMockSimulationState();

  // --- Project Operations ---
  async getProjects(): Promise<ProjectItem[]> { return mockProjectOps.getProjects(this); }
  async saveProject(name: string, content: string): Promise<number> { return mockProjectOps.saveProject(this, name, content); }
  async loadProject(id: number): Promise<ProjectItem | null> { return mockProjectOps.loadProject(this, id); }
  async deleteProject(id: number): Promise<boolean> { return mockProjectOps.deleteProject(this, id); }
  async updateProject(id: number, content: string): Promise<boolean> { return mockProjectOps.updateProject(this, id, content); }
  async exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean> {
    return mockProjectOps.exportProjectFile(this, projectName, canvasContent, yamlContent);
  }
  async importProjectFile(): Promise<string> { return mockProjectOps.importProjectFile(this); }
  async fileExists(filePath: string): Promise<boolean> { return mockProjectOps.fileExists(this, filePath); }
  async openFileFolder(filePath: string): Promise<boolean> { return mockProjectOps.openFileFolder(this, filePath); }

  // --- Autosave & Settings Operations ---
  async getAutosaveProfiles(): Promise<AutosaveItem[]> { return mockProjectOps.getAutosaveProfiles(this); }
  async clearAllAutosaves(): Promise<boolean> { return mockProjectOps.clearAllAutosaves(this); }
  async getSetting(key: string): Promise<string> { return mockProjectOps.getSetting(this, key); }
  async saveSetting(key: string, value: string): Promise<boolean> { return mockProjectOps.saveSetting(this, key, value); }

  // --- Internet Profiles ---
  async getInternetProfiles(): Promise<InternetProfileItem[]> { return mockProjectOps.getInternetProfiles(this); }
  async saveInternetProfile(name: string, profileJson: string): Promise<boolean> { return mockProjectOps.saveInternetProfile(this, name, profileJson); }
  async deleteInternetProfile(name: string): Promise<boolean> { return mockProjectOps.deleteInternetProfile(this, name); }

  // --- History Operations ---
  async getHistoryLogs(): Promise<HistoryItem[]> { return mockHistoryOps.getHistoryLogs(this); }
  async getCurrentHistoryIndex(): Promise<number> { return mockHistoryOps.getCurrentHistoryIndex(this); }
  async pushHistory(stateJson: string): Promise<void> { return mockHistoryOps.pushHistory(this, stateJson); }
  async jumpToHistory(index: number): Promise<string> { return mockHistoryOps.jumpToHistory(this, index); }
  async undo(): Promise<string | null> { return mockHistoryOps.undo(this); }
  async redo(): Promise<string | null> { return mockHistoryOps.redo(this); }

  // --- Window Operations ---
  async minimizeWindow(): Promise<void> { return mockWindowOps.minimizeWindow(this); }
  async maximizeWindow(): Promise<void> { return mockWindowOps.maximizeWindow(this); }
  async closeWindow(): Promise<void> { return mockWindowOps.closeWindow(this); }
  async calculateAppHeight(screenHeight: number): Promise<number> { return mockWindowOps.calculateAppHeight(this, screenHeight); }
  async getTargetScreen(screens: any[]): Promise<any> { return mockWindowOps.getTargetScreen(this, screens); }
  async getTargetScreenHeight(screens: any[]): Promise<number | boolean> { return mockWindowOps.getTargetScreenHeight(this, screens); }
  async openSimulationWindow(): Promise<boolean> { return mockWindowOps.openSimulationWindow(this); }
  openDevTools(): Promise<void> { return mockWindowOps.openDevTools(this); }
  async closeSimulationWindow(): Promise<boolean> { return mockWindowOps.closeSimulationWindow(this); }
  async openSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return mockWindowOps.openSidebarWindow(this, side); }
  async closeSidebarWindow(side: 'left' | 'right'): Promise<boolean> { return mockWindowOps.closeSidebarWindow(this, side); }
  async openTerminalWindow(): Promise<boolean> { return mockWindowOps.openTerminalWindow(this); }
  async closeTerminalWindow(): Promise<boolean> { return mockWindowOps.closeTerminalWindow(this); }

  // --- Simulation Operations ---
  async startSimulation(speed: number = 1): Promise<boolean> { return mockSimulationOps.startSimulation(this.simulationState, this, speed); }
  async pauseSimulation(): Promise<boolean> { return mockSimulationOps.pauseSimulation(this.simulationState, this); }
  async resumeSimulation(): Promise<boolean> { return mockSimulationOps.resumeSimulation(this.simulationState, this); }
  async stopSimulation(): Promise<boolean> { return mockSimulationOps.stopSimulation(this.simulationState, this); }
  async setSimulationSpeed(speed: number): Promise<boolean> { return mockSimulationOps.setSimulationSpeed(this.simulationState, this, speed); }
  async broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean> { return mockSimulationOps.broadcastSimulationSnapshot(this.simulationState, this, snapshotJson); }
  async getSimulationSnapshot(): Promise<string> { return mockSimulationOps.getSimulationSnapshot(this.simulationState); }

  // --- Logging Operations ---
  async writeLog(category: string, level: string, message: string): Promise<boolean> { return mockLoggingOps.writeLog(this, category, level, message); }
  async writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean> {
    return mockLoggingOps.writeLogFields(this, category, level, message, fields);
  }
  async openLogFile(filePath?: string): Promise<boolean> { return mockLoggingOps.openLogFile(this, filePath); }
  async getLogStorageInfo(): Promise<LogStorageInfo> { return mockLoggingOps.getLogStorageInfo(this); }
  async setLogRetentionDays(days: number): Promise<boolean> { return mockLoggingOps.setLogRetentionDays(this, days); }
  async setLogMaxTotalBytes(bytes: number): Promise<boolean> { return mockLoggingOps.setLogMaxTotalBytes(this, bytes); }
  async purgeAllLogs(): Promise<number> { return mockLoggingOps.purgeAllLogs(this); }

  // --- System & Updates ---
  async getSystemInfo(): Promise<SystemInfoData> { return mockSystemOps.getSystemInfo(this); }
  async getSystemResources(): Promise<SystemResourceInfo> { return mockSystemOps.getSystemResources(this); }
  async checkForUpdates(currentVersion: string): Promise<UpdateInfoData> { return this.createDefaultUpdateInfo(currentVersion); }
  async greet(name: string): Promise<string> { return mockSystemOps.greet(this, name); }
  async setInitialFile(filePath: string): Promise<void> { return mockSystemOps.setInitialFile(this, filePath); }

  // --- DockerHub & YAML Operations ---
  async generateYaml(nodesJson: string, edgesJson: string): Promise<string> { return this.generateYamlClientSideFallback(nodesJson, edgesJson); }
  async fetchDockerHubPopular(): Promise<string> { return mockSystemOps.fetchDockerHubPopular(this); }
  async fetchDockerHubTags(imageName: string): Promise<string> { return mockSystemOps.fetchDockerHubTags(this, imageName); }
  async searchDockerHub(query: string): Promise<string> { return mockSystemOps.searchDockerHub(this, query); }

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
