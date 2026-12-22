/**
 * Recent-file gateway access and loaders (autosaves + saved projects).
 */

import { IBackendGateway, WailsBackendGateway } from '@/gateway';
import { isWailsDesktop } from '@/gateway/mocks';
import { logger } from '@/features/logging/logger';
import type { RecentFileItem } from './fileBackstageTypes';
import { formatDateModified, parseNodesFromContent } from './fileBackstageFormatting';

export const isBackendAvailable = (gateway: IBackendGateway): boolean => {
  if (gateway instanceof WailsBackendGateway) {
    const globalObj = globalThis as any;
    return Boolean(globalObj?.go?.main?.App || globalObj?.window?.go?.main?.App || isWailsDesktop());
  }
  return true;
};

const fetchAutosaveProfiles = async (gateway: IBackendGateway): Promise<RecentFileItem[]> => {
  const autosaves = await gateway.getAutosaveProfiles();
  if (!Array.isArray(autosaves)) return [];

  // Sort descending by timestamp and only retain the 1 most recent autosaved session in Recent Projects
  const sorted = [...autosaves].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const latestOnly = sorted.slice(0, 1);

  const results = await Promise.all(
    latestOnly.map(async (a) => {
      let content = await gateway.getSetting(a.key);
      if (!content) {
        content = await gateway.getSetting('auto_saved_profile_content');
      }
      return {
        id: `autosave-${a.key}`,
        name: a.key,
        location: a.location,
        fullPath: a.location,
        updatedAt: formatDateModified(a.timestamp),
        isAutosave: true,
        nodes: parseNodesFromContent(content),
        content,
      };
    })
  );

  return results;
};

const fetchFallbackAutosaveProfile = async (gateway: IBackendGateway): Promise<RecentFileItem[]> => {
  const latestAutosaveKey = await gateway.getSetting('auto_saved_profile_latest');
  const latestAutosaveContent = await gateway.getSetting('auto_saved_profile_content');
  if (!latestAutosaveKey || !latestAutosaveContent) return [];

  let timestamp = Date.now();
  try {
    const parsed = JSON.parse(latestAutosaveContent);
    if (parsed.timestamp) timestamp = parsed.timestamp;
  } catch (err) {
    logger.error('[FileBackstage] Failed to parse latest autosave timestamp', err);
  }
  const autosaveLocation = `~/.kube-simulator/autosaves/${latestAutosaveKey}.infra`;
  const exists = await gateway.fileExists(autosaveLocation);
  if (!exists) return [];

  return [{
    id: 'autosave-latest',
    name: latestAutosaveKey,
    location: autosaveLocation,
    fullPath: autosaveLocation,
    updatedAt: formatDateModified(timestamp),
    isAutosave: true,
    nodes: parseNodesFromContent(latestAutosaveContent),
    content: latestAutosaveContent,
  }];
};

const fetchSavedProjects = async (gateway: IBackendGateway): Promise<RecentFileItem[]> => {
  const projects = await gateway.getProjects();
  if (!Array.isArray(projects)) return [];

  const projectChecks = projects.map(async (p) => {
    const fullPath = `~/.kube-simulator/projects/project_${p.id}.infra`;
    const exists = await gateway.fileExists(fullPath);
    if (exists) {
      return {
        id: p.id,
        name: p.name,
        location: fullPath,
        fullPath,
        updatedAt: formatDateModified(p.updatedAt || (p as any).updated_at || (p as any).created_at || Date.now()),
        nodes: parseNodesFromContent(p.content),
        content: p.content,
      } as RecentFileItem;
    }
    return null;
  });

  const results = await Promise.all(projectChecks);
  return results.filter((item): item is RecentFileItem => item !== null);
};

/** Loads autosave profiles (with fallback) followed by saved projects from the gateway. */
export const loadRecentFileItems = async (gateway: IBackendGateway): Promise<RecentFileItem[]> => {
  let items = await fetchAutosaveProfiles(gateway);
  if (items.length === 0) {
    items = await fetchFallbackAutosaveProfile(gateway);
  }
  const savedProjects = await fetchSavedProjects(gateway);
  return [...items, ...savedProjects];
};
