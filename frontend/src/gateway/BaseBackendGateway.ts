import yaml from 'js-yaml';
import {
  IBackendGateway,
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
import type { CombinedProfile, TrafficWeightProfile } from '@/types';
import { generateYamlClientSide } from '@/features/manifest/assemble';

/**
 * Base Abstract Gateway providing common helpers and single source of truth
 * for PascalCase parity aliases across Wails and Mock gateway adapters.
 */
export abstract class BaseBackendGateway implements IBackendGateway {
  // Project operations
  abstract getProjects(): Promise<ProjectItem[]>;
  abstract saveProject(name: string, content: string): Promise<number>;
  abstract loadProject(id: number): Promise<ProjectItem | null>;
  abstract deleteProject(id: number): Promise<boolean>;
  abstract updateProject(id: number, content: string): Promise<boolean>;
  abstract exportProjectFile(projectName: string, canvasContent: string, yamlContent: string): Promise<boolean>;
  abstract importProjectFile(): Promise<string>;
  abstract fileExists(filePath: string): Promise<boolean>;
  abstract openFileFolder(filePath: string): Promise<boolean>;

  // Autosave & Settings operations
  abstract getAutosaveProfiles(): Promise<AutosaveItem[]>;
  abstract clearAllAutosaves(): Promise<boolean>;
  abstract getSetting(key: string): Promise<string>;
  abstract saveSetting(key: string, value: string): Promise<boolean>;

  // Internet profiles
  abstract getInternetProfiles(): Promise<InternetProfileItem[]>;
  abstract saveInternetProfile(name: string, profileJson: string): Promise<boolean>;
  abstract deleteInternetProfile(name: string): Promise<boolean>;

  // Traffic weight profiles
  abstract getTrafficWeightProfiles(): Promise<TrafficWeightProfile[]>;
  abstract saveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean>;
  abstract deleteTrafficWeightProfile(name: string): Promise<boolean>;

  // Combined traffic + weight profiles
  abstract getCombinedProfiles(): Promise<CombinedProfile[]>;
  abstract saveCombinedProfile(name: string, profileJson: string): Promise<boolean>;
  abstract deleteCombinedProfile(name: string): Promise<boolean>;

  // History operations
  abstract getHistoryLogs(): Promise<HistoryItem[]>;
  abstract getCurrentHistoryIndex(): Promise<number>;
  abstract pushHistory(stateJson: string): Promise<void>;
  abstract jumpToHistory(index: number): Promise<string>;
  abstract undo(): Promise<string | null>;
  abstract redo(): Promise<string | null>;

  // Window operations
  abstract minimizeWindow(): Promise<void>;
  abstract maximizeWindow(): Promise<void>;
  abstract closeWindow(): Promise<void>;
  abstract openSimulationWindow(): Promise<boolean>;
  abstract openDevTools(): Promise<void>;
  abstract closeSimulationWindow(): Promise<boolean>;
  abstract openSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  abstract closeSidebarWindow(side: 'left' | 'right'): Promise<boolean>;
  abstract openTerminalWindow(): Promise<boolean>;
  abstract closeTerminalWindow(): Promise<boolean>;
  abstract openTrafficProfileWindow(): Promise<boolean>;
  abstract closeTrafficProfileWindow(): Promise<boolean>;
  abstract calculateAppHeight(screenHeight: number): Promise<number>;
  abstract getTargetScreen(screens: any[]): Promise<any>;
  abstract getTargetScreenHeight(screens: any[]): Promise<number | boolean>;

  // Simulation operations
  abstract startSimulation(speed?: number): Promise<boolean>;
  abstract pauseSimulation(): Promise<boolean>;
  abstract resumeSimulation(): Promise<boolean>;
  abstract stopSimulation(): Promise<boolean>;
  abstract setSimulationSpeed(speed: number): Promise<boolean>;
  abstract broadcastSimulationSnapshot(snapshotJson: string): Promise<boolean>;
  abstract getSimulationSnapshot(): Promise<string>;
  abstract recordSimulationMetricBatch(batchJson: string): Promise<boolean>;
  abstract flushSimulationMetricHistory(): Promise<boolean>;
  abstract getSimulationMetricHistory(runId: string, limit?: number): Promise<string>;
  abstract querySimulationMetricHistory(queryJson: string): Promise<string>;
  abstract clearSimulationMetricHistory(): Promise<boolean>;

  // Logging & diagnostics
  abstract writeLog(category: string, level: string, message: string): Promise<boolean>;
  abstract writeLogFields(category: string, level: string, message: string, fields: LogFields): Promise<boolean>;
  abstract openLogFile(filePath?: string): Promise<boolean>;
  abstract getLogStorageInfo(): Promise<LogStorageInfo>;
  abstract setLogRetentionDays(days: number): Promise<boolean>;
  abstract setLogMaxTotalBytes(bytes: number): Promise<boolean>;
  abstract purgeAllLogs(): Promise<number>;

  // System & Updates
  abstract getSystemInfo(): Promise<SystemInfoData>;
  abstract getSystemResources(): Promise<SystemResourceInfo>;
  abstract checkForUpdates(currentVersion: string): Promise<UpdateInfoData>;
  abstract greet(name: string): Promise<string>;
  abstract setInitialFile(filePath: string): Promise<void>;

  // DockerHub & YAML operations
  abstract generateYaml(nodesJson: string, edgesJson: string): Promise<string>;
  abstract fetchDockerHubPopular(): Promise<string>;
  abstract fetchDockerHubTags(imageName: string): Promise<string>;
  abstract searchDockerHub(query: string): Promise<string>;

  // Event handling
  abstract onEvent(eventName: string, callback: (...args: any[]) => void): () => void;
  abstract emitEvent(eventName: string, ...args: any[]): void;

  /**
   * Converts a JSON string containing manifest objects into formatted YAML with '---' separators.
   */
  protected convertJsonManifestsToYaml(jsonStr: string): string {
    if (!jsonStr) return '';
    try {
      const objects = JSON.parse(jsonStr);
      if (Array.isArray(objects)) {
        return objects.map((obj) => yaml.dump(obj, { indent: 2, noRefs: true })).join('---\n');
      }
      return jsonStr;
    } catch {
      return jsonStr;
    }
  }

  /**
   * Generates YAML manifest client-side from nodes and edges JSON strings.
   */
  protected generateYamlClientSideFallback(nodesJson: string, edgesJson: string): string {
    try {
      const nodes = JSON.parse(nodesJson || '[]');
      const edges = JSON.parse(edgesJson || '[]');
      return generateYamlClientSide(nodes, edges);
    } catch {
      return '';
    }
  }

  /**
   * Creates default update information object.
   */
  protected createDefaultUpdateInfo(currentVersion: string): UpdateInfoData {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      releaseUrl: '',
      isPrerelease: false,
    };
  }

  // --- PascalCase Parity Aliases (Single Source of Truth) ---
  CalculateAppHeight(s: number) { return this.calculateAppHeight(s); }
  CheckForUpdates(v: string) { return this.checkForUpdates(v); }
  ClearAllAutosaves() { return this.clearAllAutosaves(); }
  CloseSimulationWindow() { return this.closeSimulationWindow(); }
  OpenSidebarWindow(side: 'left' | 'right') { return this.openSidebarWindow(side); }
  CloseSidebarWindow(side: 'left' | 'right') { return this.closeSidebarWindow(side); }
  OpenTerminalWindow() { return this.openTerminalWindow(); }
  CloseTerminalWindow() { return this.closeTerminalWindow(); }
  OpenTrafficProfileWindow() { return this.openTrafficProfileWindow(); }
  CloseTrafficProfileWindow() { return this.closeTrafficProfileWindow(); }
  CloseWindow() { return this.closeWindow(); }
  DeleteCombinedProfile(n: string) { return this.deleteCombinedProfile(n); }
  DeleteInternetProfile(n: string) { return this.deleteInternetProfile(n); }
  DeleteTrafficWeightProfile(n: string) { return this.deleteTrafficWeightProfile(n); }
  DeleteProject(id: number) { return this.deleteProject(id); }
  ExportProjectFile(p: string, c: string, y: string) { return this.exportProjectFile(p, c, y); }
  FetchDockerHubPopular() { return this.fetchDockerHubPopular(); }
  FetchDockerHubTags(i: string) { return this.fetchDockerHubTags(i); }
  FileExists(p: string) { return this.fileExists(p); }
  GetAutosaveProfiles() { return this.getAutosaveProfiles(); }
  GetCurrentHistoryIndex() { return this.getCurrentHistoryIndex(); }
  GetHistoryLogs() { return this.getHistoryLogs(); }
  GetCombinedProfiles() { return this.getCombinedProfiles(); }
  GetInternetProfiles() { return this.getInternetProfiles(); }
  GetTrafficWeightProfiles() { return this.getTrafficWeightProfiles(); }
  GetProjects() { return this.getProjects(); }
  GetSetting(k: string) { return this.getSetting(k); }
  GetSystemInfo() { return this.getSystemInfo(); }
  GetSystemResources() { return this.getSystemResources(); }
  GetTargetScreen(s: any[]) { return this.getTargetScreen(s); }
  GetTargetScreenHeight(s: any[]) { return this.getTargetScreenHeight(s); }
  Greet(n: string) { return this.greet(n); }
  ImportProjectFile() { return this.importProjectFile(); }
  JumpToHistory(i: number) { return this.jumpToHistory(i); }
  LoadProject(id: number) { return this.loadProject(id); }
  MaximizeWindow() { return this.maximizeWindow(); }
  MinimizeWindow() { return this.minimizeWindow(); }
  OpenFileFolder(p: string) { return this.openFileFolder(p); }
  OpenLogFile(p?: string) { return this.openLogFile(p); }
  OpenSimulationWindow() { return this.openSimulationWindow(); }
  OpenDevTools() { return this.openDevTools(); }
  PushHistory(s: string) { return this.pushHistory(s); }
  Redo() { return this.redo(); }
  SaveCombinedProfile(n: string, p: string) { return this.saveCombinedProfile(n, p); }
  SaveInternetProfile(n: string, p: string) { return this.saveInternetProfile(n, p); }
  SaveTrafficWeightProfile(n: string, p: string) { return this.saveTrafficWeightProfile(n, p); }
  SaveProject(n: string, c: string) { return this.saveProject(n, c); }
  SaveSetting(k: string, v: string) { return this.saveSetting(k, v); }
  SearchDockerHub(q: string) { return this.searchDockerHub(q); }
  SetInitialFile(p: string) { return this.setInitialFile(p); }
  SetSimulationSpeed(s: number) { return this.setSimulationSpeed(s); }
  StartSimulation(s?: number) { return this.startSimulation(s); }
  PauseSimulation() { return this.pauseSimulation(); }
  ResumeSimulation() { return this.resumeSimulation(); }
  StopSimulation() { return this.stopSimulation(); }
  BroadcastSimulationSnapshot(s: string) { return this.broadcastSimulationSnapshot(s); }
  GetSimulationSnapshot() { return this.getSimulationSnapshot(); }
  RecordSimulationMetricBatch(b: string) { return this.recordSimulationMetricBatch(b); }
  FlushSimulationMetricHistory() { return this.flushSimulationMetricHistory(); }
  GetSimulationMetricHistory(r: string, l?: number) { return this.getSimulationMetricHistory(r, l); }
  QuerySimulationMetricHistory(q: string) { return this.querySimulationMetricHistory(q); }
  ClearSimulationMetricHistory() { return this.clearSimulationMetricHistory(); }
  Undo() { return this.undo(); }
  UpdateProject(id: number, c: string) { return this.updateProject(id, c); }
  WriteLog(c: string, l: string, m: string) { return this.writeLog(c, l, m); }
  WriteLogFields(c: string, l: string, m: string, id: string, actor: string, resourceId: string, status: string) {
    return this.writeLogFields(c, l, m, { id, actor, resourceId, status });
  }
  GetLogStorageInfo() { return this.getLogStorageInfo(); }
  SetLogRetentionDays(d: number) { return this.setLogRetentionDays(d); }
  SetLogMaxTotalBytes(b: number) { return this.setLogMaxTotalBytes(b); }
  PurgeAllLogs() { return this.purgeAllLogs(); }
}
