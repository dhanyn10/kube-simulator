import { ProjectItem, AutosaveItem, InternetProfileItem } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';
import type { CombinedProfile, TrafficWeightProfile } from '@/types';

function getProjects(ctx: MockGatewayContext): Promise<ProjectItem[]> {
  return Promise.resolve(Array.from(ctx.projects.values()));
}

function saveProject(ctx: MockGatewayContext, name: string, content: string): Promise<number> {
  const id = Date.now();
  ctx.projects.set(id, {
    id,
    name,
    content,
    createdAt: id,
    updatedAt: id,
  });
  return Promise.resolve(id);
}

function loadProject(ctx: MockGatewayContext, id: number): Promise<ProjectItem | null> {
  return Promise.resolve(ctx.projects.get(id) || null);
}

function deleteProject(ctx: MockGatewayContext, id: number): Promise<boolean> {
  return Promise.resolve(ctx.projects.delete(id));
}

function updateProject(ctx: MockGatewayContext, id: number, content: string): Promise<boolean> {
  const existing = ctx.projects.get(id);
  if (!existing) return Promise.resolve(false);
  ctx.projects.set(id, {
    ...existing,
    content,
    updatedAt: Date.now(),
  });
  return Promise.resolve(true);
}

function exportProjectFile(
  _ctx: MockGatewayContext,
  _projectName: string,
  _canvasContent: string,
  _yamlContent: string
): Promise<boolean> {
  return Promise.resolve(true);
}

function importProjectFile(_ctx: MockGatewayContext): Promise<string> {
  return Promise.resolve('');
}

function fileExists(_ctx: MockGatewayContext, _filePath: string): Promise<boolean> {
  return Promise.resolve(true);
}

function openFileFolder(_ctx: MockGatewayContext, _filePath: string): Promise<boolean> {
  return Promise.resolve(true);
}

function getAutosaveProfiles(ctx: MockGatewayContext): Promise<AutosaveItem[]> {
  return Promise.resolve([...ctx.autosaves]);
}

function clearAllAutosaves(ctx: MockGatewayContext): Promise<boolean> {
  ctx.autosaves = [];
  return Promise.resolve(true);
}

function getSetting(ctx: MockGatewayContext, key: string): Promise<string> {
  return Promise.resolve(ctx.settings.get(key) || '');
}

function saveSetting(ctx: MockGatewayContext, key: string, value: string): Promise<boolean> {
  ctx.settings.set(key, value);
  return Promise.resolve(true);
}

function getInternetProfiles(ctx: MockGatewayContext): Promise<InternetProfileItem[]> {
  return Promise.resolve(Array.from(ctx.internetProfiles.values()));
}

function saveInternetProfile(
  ctx: MockGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  try {
    const parsed = JSON.parse(profileJson);
    ctx.internetProfiles.set(name, { ...parsed, name });
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

function deleteInternetProfile(ctx: MockGatewayContext, name: string): Promise<boolean> {
  return Promise.resolve(ctx.internetProfiles.delete(name));
}

function getTrafficWeightProfiles(ctx: MockGatewayContext): Promise<TrafficWeightProfile[]> {
  return Promise.resolve(Array.from(ctx.trafficWeightProfiles.values()));
}

function saveTrafficWeightProfile(
  ctx: MockGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  try {
    const parsed = JSON.parse(profileJson);
    ctx.trafficWeightProfiles.set(name, { ...parsed, name });
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

function deleteTrafficWeightProfile(ctx: MockGatewayContext, name: string): Promise<boolean> {
  return Promise.resolve(ctx.trafficWeightProfiles.delete(name));
}

function getCombinedProfiles(ctx: MockGatewayContext): Promise<CombinedProfile[]> {
  return Promise.resolve(Array.from(ctx.combinedProfiles.values()));
}

function saveCombinedProfile(
  ctx: MockGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  try {
    const parsed = JSON.parse(profileJson);
    ctx.combinedProfiles.set(name, { ...parsed, name });
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

function deleteCombinedProfile(ctx: MockGatewayContext, name: string): Promise<boolean> {
  return Promise.resolve(ctx.combinedProfiles.delete(name));
}

export const mockProjectOps = {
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
