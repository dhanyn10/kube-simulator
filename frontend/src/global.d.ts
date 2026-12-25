import { HistoryLog, Project } from "./types";

declare module '*.css' {
  const content: { [className: string]: string };
  export default content;
}

declare module '*.svg' {
  const content: string;
  export default content;
}

interface WailsApp {
  Greet(name: string): Promise<string>;
  PushHistory(state: string): Promise<void>;
  Undo(): Promise<string>;
  Redo(): Promise<string>;
  JumpToHistory(index: number): Promise<string>;
  GetCurrentHistoryIndex(): Promise<number>;
  GetHistoryLogs(): Promise<HistoryLog[]>;
  SaveProject(name: string, content: string): Promise<number>;
  UpdateProject(id: number, content: string): Promise<boolean>;
  ExportProjectFile(name: string, canvasContent: string, yamlContent: string): Promise<boolean>;
  ImportProjectFile(): Promise<string>;
  GetProjects(): Promise<Project[]>;
  LoadProject(id: number): Promise<Project>;
  DeleteProject(id: number): Promise<boolean>;
  SaveSetting(key: string, value: string): Promise<boolean>;
  OpenFileFolder(location: string): Promise<boolean>;
  FileExists(location: string): Promise<boolean>;
  GetAutosaveProfiles(): Promise<Array<{ key: string; timestamp: number; location: string }>>;
  ClearAllAutosaves(): Promise<boolean>;
  GetInternetProfiles(): Promise<Array<{ name: string; hourly?: Record<string, number>; daily?: Record<string, number>; timestamp?: number }>>;
  SaveInternetProfile(name: string, profileJson: string): Promise<boolean>;
  DeleteInternetProfile(name: string): Promise<boolean>;
  GetTrafficWeightProfiles(): Promise<Array<{ name: string; entries?: Array<{ id: string; label: string; probability: number; weight: number }>; timestamp?: number }>>;
  SaveTrafficWeightProfile(name: string, profileJson: string): Promise<boolean>;
  DeleteTrafficWeightProfile(name: string): Promise<boolean>;
  GetSetting(key: string): Promise<string>;
  WriteLog(category: string, level: string, message: string): Promise<boolean>;
  WriteLogFields(
    category: string,
    level: string,
    message: string,
    id: string,
    actor: string,
    resourceId: string,
    status: string,
  ): Promise<boolean>;
  MinimizeWindow(): Promise<void>;
  MaximizeWindow(): Promise<void>;
  CloseWindow(): Promise<void>;
}

declare global {
  interface Window {
    useFlowStore: any;
    go: {
      main: {
        App: WailsApp;
      };
    };
    runtime: {
      EventsEmit(eventName: string, ...args: any[]): void;
      EventsOn(eventName: string, callback: (...args: any[]) => void): void;
      WindowSetTitle(title: string): void;
      // Add other Wails runtime methods if needed
    };
  }

  var useFlowStore: any;
  var go: {
    main: {
      App: WailsApp;
    };
  };
  var runtime: {
    EventsEmit(eventName: string, ...args: any[]): void;
    EventsOn(eventName: string, callback: (...args: any[]) => void): void;
    WindowSetTitle(title: string): void;
  };
}
