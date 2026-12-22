import { SystemInfoData, SystemResourceInfo } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';
import { APP_VERSION } from '@/constants/config';

async function getSystemInfo(_ctx: MockGatewayContext): Promise<SystemInfoData> {
  return {
    os: 'mock-os',
    arch: 'mock-arch',
    goVersion: 'go1.25.0',
    version: APP_VERSION,
  };
}

async function getSystemResources(_ctx: MockGatewayContext): Promise<SystemResourceInfo> {
  return {
    cpuCores: 8,
    cpuUsage: 15,
    totalMemoryGB: 16,
    freeMemoryGB: 12,
  };
}

async function greet(_ctx: MockGatewayContext, name: string): Promise<string> {
  return `Hello ${name}!`;
}

async function setInitialFile(ctx: MockGatewayContext, filePath: string): Promise<void> {
  ctx.initialFile = filePath;
}

async function fetchDockerHubPopular(_ctx: MockGatewayContext): Promise<string> {
  return JSON.stringify({
    results: [
      { name: 'nginx', description: 'Official build of Nginx.' },
      { name: 'redis', description: 'In-memory data structure store' },
    ],
  });
}

async function fetchDockerHubTags(_ctx: MockGatewayContext, _imageName: string): Promise<string> {
  return JSON.stringify({
    results: [{ name: 'latest' }, { name: 'alpine' }],
  });
}

async function searchDockerHub(_ctx: MockGatewayContext, query: string): Promise<string> {
  return JSON.stringify({
    results: [{ repo_name: query, short_description: `Mock query: ${query}` }],
  });
}

export const mockSystemOps = {
  getSystemInfo,
  getSystemResources,
  greet,
  setInitialFile,
  fetchDockerHubPopular,
  fetchDockerHubTags,
  searchDockerHub,
};
