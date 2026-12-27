import {
  ProjectItem,
  AutosaveItem,
  InternetProfileItem,
} from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';
import type { CombinedProfile, TrafficWeightProfile } from '@/types';

function getProjects(ctx: WailsGatewayContext): Promise<ProjectItem[]> {
  if (typeof ctx.app?.GetProjects === 'function') {
    return Promise.resolve(ctx.app.GetProjects());
  }
  return Promise.resolve([]);
}

function saveProject(ctx: WailsGatewayContext, name: string, content: string): Promise<number> {
  if (typeof ctx.app?.SaveProject === 'function') {
    return Promise.resolve(ctx.app.SaveProject(name, content));
  }
  const g = typeof globalThis !== 'undefined' ? (globalThis as any) : undefined;
  if (g?.go?.main?.App || g?.window?.go?.main?.App) {
    return Promise.resolve(0);
  }
  return Promise.resolve(Date.now());
}

function loadProject(ctx: WailsGatewayContext, id: number): Promise<ProjectItem | null> {
  if (typeof ctx.app?.LoadProject === 'function') {
    return Promise.resolve(ctx.app.LoadProject(id));
  }
  return Promise.resolve(null);
}

function deleteProject(ctx: WailsGatewayContext, id: number): Promise<boolean> {
  if (typeof ctx.app?.DeleteProject === 'function') {
    return Promise.resolve(ctx.app.DeleteProject(id));
  }
  return Promise.resolve(true);
}

function updateProject(ctx: WailsGatewayContext, id: number, content: string): Promise<boolean> {
  if (typeof ctx.app?.UpdateProject === 'function') {
    return Promise.resolve(ctx.app.UpdateProject(id, content));
  }
  return Promise.resolve(true);
}

function exportProjectFile(
  ctx: WailsGatewayContext,
  projectName: string,
  canvasContent: string,
  yamlContent: string
): Promise<boolean> {
  if (typeof ctx.app?.ExportProjectFile === 'function') {
    return Promise.resolve(ctx.app.ExportProjectFile(projectName, canvasContent, yamlContent));
  }
  return Promise.resolve(true);
}

function importProjectFile(ctx: WailsGatewayContext): Promise<string> {
  if (typeof ctx.app?.ImportProjectFile === 'function') {
    return Promise.resolve(ctx.app.ImportProjectFile());
  }
  return Promise.resolve('');
}

function fileExists(ctx: WailsGatewayContext, filePath: string): Promise<boolean> {
  if (typeof ctx.app?.FileExists === 'function') {
    return Promise.resolve(ctx.app.FileExists(filePath));
  }
  return Promise.resolve(true);
}

function openFileFolder(ctx: WailsGatewayContext, filePath: string): Promise<boolean> {
  if (typeof ctx.app?.OpenFileFolder === 'function') {
    return Promise.resolve(ctx.app.OpenFileFolder(filePath));
  }
  return Promise.resolve(true);
}

function getAutosaveProfiles(ctx: WailsGatewayContext): Promise<AutosaveItem[]> {
  if (typeof ctx.app?.GetAutosaveProfiles === 'function') {
    return Promise.resolve(ctx.app.GetAutosaveProfiles());
  }
  return Promise.resolve([]);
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

function getSetting(ctx: WailsGatewayContext, key: string): Promise<string> {
  if (typeof ctx.app?.GetSetting === 'function') {
    return Promise.resolve(ctx.app.GetSetting(key));
  }
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return Promise.resolve(globalThis.localStorage.getItem(key) || '');
  }
  return Promise.resolve('');
}

function saveSetting(ctx: WailsGatewayContext, key: string, value: string): Promise<boolean> {
  if (typeof ctx.app?.SaveSetting === 'function') {
    return Promise.resolve(ctx.app.SaveSetting(key, value));
  }
  const g = typeof globalThis !== 'undefined' ? (globalThis as any) : undefined;
  if (g?.go?.main?.App || g?.window?.go?.main?.App) {
    return Promise.resolve(false);
  }
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    globalThis.localStorage.setItem(key, value);
  }
  return Promise.resolve(true);
}

function getInternetProfiles(ctx: WailsGatewayContext): Promise<InternetProfileItem[]> {
  if (typeof ctx.app?.GetInternetProfiles === 'function') {
    return Promise.resolve(ctx.app.GetInternetProfiles());
  }
  return Promise.resolve([]);
}

function saveInternetProfile(
  ctx: WailsGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  if (typeof ctx.app?.SaveInternetProfile === 'function') {
    return Promise.resolve(ctx.app.SaveInternetProfile(name, profileJson));
  }
  return Promise.resolve(true);
}

function deleteInternetProfile(ctx: WailsGatewayContext, name: string): Promise<boolean> {
  if (typeof ctx.app?.DeleteInternetProfile === 'function') {
    return Promise.resolve(ctx.app.DeleteInternetProfile(name));
  }
  return Promise.resolve(true);
}

function getTrafficWeightProfiles(ctx: WailsGatewayContext): Promise<TrafficWeightProfile[]> {
  if (typeof ctx.app?.GetTrafficWeightProfiles === 'function') {
    return Promise.resolve(ctx.app.GetTrafficWeightProfiles());
  }
  return Promise.resolve([]);
}

function saveTrafficWeightProfile(
  ctx: WailsGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  if (typeof ctx.app?.SaveTrafficWeightProfile === 'function') {
    return Promise.resolve(ctx.app.SaveTrafficWeightProfile(name, profileJson));
  }
  return Promise.resolve(true);
}

function deleteTrafficWeightProfile(ctx: WailsGatewayContext, name: string): Promise<boolean> {
  if (typeof ctx.app?.DeleteTrafficWeightProfile === 'function') {
    return Promise.resolve(ctx.app.DeleteTrafficWeightProfile(name));
  }
  return Promise.resolve(true);
}

function getCombinedProfiles(ctx: WailsGatewayContext): Promise<CombinedProfile[]> {
  if (typeof ctx.app?.GetCombinedProfiles === 'function') {
    return Promise.resolve(ctx.app.GetCombinedProfiles());
  }
  return Promise.resolve([]);
}

function saveCombinedProfile(
  ctx: WailsGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  if (typeof ctx.app?.SaveCombinedProfile === 'function') {
    return Promise.resolve(ctx.app.SaveCombinedProfile(name, profileJson));
  }
  return Promise.resolve(true);
}

function deleteCombinedProfile(ctx: WailsGatewayContext, name: string): Promise<boolean> {
  if (typeof ctx.app?.DeleteCombinedProfile === 'function') {
    return Promise.resolve(ctx.app.DeleteCombinedProfile(name));
  }
  return Promise.resolve(true);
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
  getTrafficWeightProfiles,
  saveTrafficWeightProfile,
  deleteTrafficWeightProfile,
  getCombinedProfiles,
  saveCombinedProfile,
  deleteCombinedProfile,
};
