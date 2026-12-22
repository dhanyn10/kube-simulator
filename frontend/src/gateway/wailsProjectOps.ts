import {
  ProjectItem,
  AutosaveItem,
  InternetProfileItem,
} from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';

async function getProjects(ctx: WailsGatewayContext): Promise<ProjectItem[]> {
  if (typeof ctx.app?.GetProjects === 'function') {
    return ctx.app.GetProjects();
  }
  return [];
}

async function saveProject(ctx: WailsGatewayContext, name: string, content: string): Promise<number> {
  if (typeof ctx.app?.SaveProject === 'function') {
    return ctx.app.SaveProject(name, content);
  }
  const g = typeof globalThis !== 'undefined' ? (globalThis as any) : undefined;
  if (g?.go?.main?.App || g?.window?.go?.main?.App) {
    return 0;
  }
  return Date.now();
}

async function loadProject(ctx: WailsGatewayContext, id: number): Promise<ProjectItem | null> {
  if (typeof ctx.app?.LoadProject === 'function') {
    return ctx.app.LoadProject(id);
  }
  return null;
}

async function deleteProject(ctx: WailsGatewayContext, id: number): Promise<boolean> {
  if (typeof ctx.app?.DeleteProject === 'function') {
    return ctx.app.DeleteProject(id);
  }
  return true;
}

async function updateProject(ctx: WailsGatewayContext, id: number, content: string): Promise<boolean> {
  if (typeof ctx.app?.UpdateProject === 'function') {
    return ctx.app.UpdateProject(id, content);
  }
  return true;
}

async function exportProjectFile(
  ctx: WailsGatewayContext,
  projectName: string,
  canvasContent: string,
  yamlContent: string
): Promise<boolean> {
  if (typeof ctx.app?.ExportProjectFile === 'function') {
    return ctx.app.ExportProjectFile(projectName, canvasContent, yamlContent);
  }
  return true;
}

async function importProjectFile(ctx: WailsGatewayContext): Promise<string> {
  if (typeof ctx.app?.ImportProjectFile === 'function') {
    return ctx.app.ImportProjectFile();
  }
  return '';
}

async function fileExists(ctx: WailsGatewayContext, filePath: string): Promise<boolean> {
  if (typeof ctx.app?.FileExists === 'function') {
    return ctx.app.FileExists(filePath);
  }
  return true;
}

async function openFileFolder(ctx: WailsGatewayContext, filePath: string): Promise<boolean> {
  if (typeof ctx.app?.OpenFileFolder === 'function') {
    return ctx.app.OpenFileFolder(filePath);
  }
  return true;
}

async function getAutosaveProfiles(ctx: WailsGatewayContext): Promise<AutosaveItem[]> {
  if (typeof ctx.app?.GetAutosaveProfiles === 'function') {
    return ctx.app.GetAutosaveProfiles();
  }
  return [];
}

async function clearAllAutosaves(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.ClearAllAutosaves === 'function') {
    return ctx.app.ClearAllAutosaves();
  }
  if (typeof ctx.app?.SaveSetting === 'function') {
    await ctx.app.SaveSetting('auto_saved_profile_latest', '');
    await ctx.app.SaveSetting('auto_saved_profile_content', '');
    return true;
  }
  return true;
}

async function getSetting(ctx: WailsGatewayContext, key: string): Promise<string> {
  if (typeof ctx.app?.GetSetting === 'function') {
    return ctx.app.GetSetting(key);
  }
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage.getItem(key) || '';
  }
  return '';
}

async function saveSetting(ctx: WailsGatewayContext, key: string, value: string): Promise<boolean> {
  if (typeof ctx.app?.SaveSetting === 'function') {
    return ctx.app.SaveSetting(key, value);
  }
  const g = typeof globalThis !== 'undefined' ? (globalThis as any) : undefined;
  if (g?.go?.main?.App || g?.window?.go?.main?.App) {
    return false;
  }
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    globalThis.localStorage.setItem(key, value);
  }
  return true;
}

async function getInternetProfiles(ctx: WailsGatewayContext): Promise<InternetProfileItem[]> {
  if (typeof ctx.app?.GetInternetProfiles === 'function') {
    return ctx.app.GetInternetProfiles();
  }
  return [];
}

async function saveInternetProfile(
  ctx: WailsGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  if (typeof ctx.app?.SaveInternetProfile === 'function') {
    return ctx.app.SaveInternetProfile(name, profileJson);
  }
  return true;
}

async function deleteInternetProfile(ctx: WailsGatewayContext, name: string): Promise<boolean> {
  if (typeof ctx.app?.DeleteInternetProfile === 'function') {
    return ctx.app.DeleteInternetProfile(name);
  }
  return true;
}

export const wailsProjectOps = {
  getProjects,
  saveProject,
  loadProject,
  deleteProject,
  updateProject,
  exportProjectFile,
  importProjectFile,
  fileExists,
  openFileFolder,
  getAutosaveProfiles,
  clearAllAutosaves,
  getSetting,
  saveSetting,
  getInternetProfiles,
  saveInternetProfile,
  deleteInternetProfile,
};
