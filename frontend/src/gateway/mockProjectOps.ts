import { ProjectItem, AutosaveItem, InternetProfileItem } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';

async function getProjects(ctx: MockGatewayContext): Promise<ProjectItem[]> {
  return Array.from(ctx.projects.values());
}

async function saveProject(ctx: MockGatewayContext, name: string, content: string): Promise<number> {
  const id = Date.now();
  ctx.projects.set(id, {
    id,
    name,
    content,
    createdAt: id,
    updatedAt: id,
  });
  return id;
}

async function loadProject(ctx: MockGatewayContext, id: number): Promise<ProjectItem | null> {
  return ctx.projects.get(id) || null;
}

async function deleteProject(ctx: MockGatewayContext, id: number): Promise<boolean> {
  return ctx.projects.delete(id);
}

async function updateProject(ctx: MockGatewayContext, id: number, content: string): Promise<boolean> {
  const existing = ctx.projects.get(id);
  if (!existing) return false;
  ctx.projects.set(id, {
    ...existing,
    content,
    updatedAt: Date.now(),
  });
  return true;
}

async function exportProjectFile(
  _ctx: MockGatewayContext,
  _projectName: string,
  _canvasContent: string,
  _yamlContent: string
): Promise<boolean> {
  return true;
}

async function importProjectFile(_ctx: MockGatewayContext): Promise<string> {
  return '';
}

async function fileExists(_ctx: MockGatewayContext, _filePath: string): Promise<boolean> {
  return true;
}

async function openFileFolder(_ctx: MockGatewayContext, _filePath: string): Promise<boolean> {
  return true;
}

async function getAutosaveProfiles(ctx: MockGatewayContext): Promise<AutosaveItem[]> {
  return [...ctx.autosaves];
}

async function clearAllAutosaves(ctx: MockGatewayContext): Promise<boolean> {
  ctx.autosaves = [];
  return true;
}

async function getSetting(ctx: MockGatewayContext, key: string): Promise<string> {
  return ctx.settings.get(key) || '';
}

async function saveSetting(ctx: MockGatewayContext, key: string, value: string): Promise<boolean> {
  ctx.settings.set(key, value);
  return true;
}

async function getInternetProfiles(ctx: MockGatewayContext): Promise<InternetProfileItem[]> {
  return Array.from(ctx.internetProfiles.values());
}

async function saveInternetProfile(
  ctx: MockGatewayContext,
  name: string,
  profileJson: string
): Promise<boolean> {
  try {
    const parsed = JSON.parse(profileJson);
    ctx.internetProfiles.set(name, { ...parsed, name });
    return true;
  } catch {
    return false;
  }
}

async function deleteInternetProfile(ctx: MockGatewayContext, name: string): Promise<boolean> {
  return ctx.internetProfiles.delete(name);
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
};
