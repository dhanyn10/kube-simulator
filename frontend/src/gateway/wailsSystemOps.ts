import type { SystemInfoData, SystemResourceInfo } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';
import { APP_VERSION } from '@/constants/config';

async function getSystemInfo(ctx: WailsGatewayContext): Promise<SystemInfoData> {
  if (typeof ctx.app?.GetSystemInfo === 'function') {
    return ctx.app.GetSystemInfo();
  }
  return {
    os: 'unknown',
    arch: 'unknown',
    goVersion: '',
    version: APP_VERSION,
  };
}

async function getSystemResources(ctx: WailsGatewayContext): Promise<SystemResourceInfo> {
  if (typeof ctx.app?.GetSystemResources === 'function') {
    return ctx.app.GetSystemResources();
  }
  return {
    cpuCores: 4,
    cpuUsage: 0,
    totalMemoryGB: 8,
    freeMemoryGB: 4,
  };
}

async function greet(ctx: WailsGatewayContext, name: string): Promise<string> {
  if (typeof ctx.app?.Greet === 'function') {
    return ctx.app.Greet(name);
  }
  return `Hello ${name}!`;
}

async function setInitialFile(ctx: WailsGatewayContext, filePath: string): Promise<void> {
  if (typeof ctx.app?.SetInitialFile === 'function') {
    await ctx.app.SetInitialFile(filePath);
  }
}

async function fetchDockerHubPopular(ctx: WailsGatewayContext): Promise<string> {
  if (typeof ctx.app?.FetchDockerHubPopular === 'function') {
    return ctx.app.FetchDockerHubPopular();
  }
  return JSON.stringify({ results: [] });
}

async function fetchDockerHubTags(ctx: WailsGatewayContext, imageName: string): Promise<string> {
  if (typeof ctx.app?.FetchDockerHubTags === 'function') {
    return ctx.app.FetchDockerHubTags(imageName);
  }
  return JSON.stringify({ results: [] });
}

async function searchDockerHub(ctx: WailsGatewayContext, query: string): Promise<string> {
  if (typeof ctx.app?.SearchDockerHub === 'function') {
    return ctx.app.SearchDockerHub(query);
  }
  return JSON.stringify({ results: [] });
}

export const wailsSystemOps = {
  getSystemInfo,
  getSystemResources,
  greet,
  setInitialFile,
  fetchDockerHubPopular,
  fetchDockerHubTags,
  searchDockerHub,
};
