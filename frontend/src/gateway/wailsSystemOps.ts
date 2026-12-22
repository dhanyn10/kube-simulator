import type { SystemInfoData, SystemResourceInfo } from './IBackendGateway';
import type { WailsGatewayContext } from './wailsGatewayContext';
import { APP_VERSION } from '@/constants/config';

function getSystemInfo(ctx: WailsGatewayContext): Promise<SystemInfoData> {
  if (typeof ctx.app?.GetSystemInfo === 'function') {
    return Promise.resolve(ctx.app.GetSystemInfo());
  }
  return Promise.resolve({
    os: 'unknown',
    arch: 'unknown',
    goVersion: '',
    version: APP_VERSION,
  });
}

function getSystemResources(ctx: WailsGatewayContext): Promise<SystemResourceInfo> {
  if (typeof ctx.app?.GetSystemResources === 'function') {
    return Promise.resolve(ctx.app.GetSystemResources());
  }
  return Promise.resolve({
    cpuCores: 4,
    cpuUsage: 0,
    totalMemoryGB: 8,
    freeMemoryGB: 4,
  });
}

function greet(ctx: WailsGatewayContext, name: string): Promise<string> {
  if (typeof ctx.app?.Greet === 'function') {
    return Promise.resolve(ctx.app.Greet(name));
  }
  return Promise.resolve(`Hello ${name}!`);
}

async function setInitialFile(ctx: WailsGatewayContext, filePath: string): Promise<void> {
  if (typeof ctx.app?.SetInitialFile === 'function') {
    await ctx.app.SetInitialFile(filePath);
  }
}

function fetchDockerHubPopular(ctx: WailsGatewayContext): Promise<string> {
  if (typeof ctx.app?.FetchDockerHubPopular === 'function') {
    return Promise.resolve(ctx.app.FetchDockerHubPopular());
  }
  return Promise.resolve(JSON.stringify({ results: [] }));
}

function fetchDockerHubTags(ctx: WailsGatewayContext, imageName: string): Promise<string> {
  if (typeof ctx.app?.FetchDockerHubTags === 'function') {
    return Promise.resolve(ctx.app.FetchDockerHubTags(imageName));
  }
  return Promise.resolve(JSON.stringify({ results: [] }));
}

function searchDockerHub(ctx: WailsGatewayContext, query: string): Promise<string> {
  if (typeof ctx.app?.SearchDockerHub === 'function') {
    return Promise.resolve(ctx.app.SearchDockerHub(query));
  }
  return Promise.resolve(JSON.stringify({ results: [] }));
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
