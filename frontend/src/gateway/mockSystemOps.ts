import { SystemInfoData, SystemResourceInfo } from './IBackendGateway';
import type { MockGatewayContext } from './mockGatewayContext';
import { APP_VERSION } from '@/constants/config';

function getSystemInfo(_ctx: MockGatewayContext): Promise<SystemInfoData> {
  return Promise.resolve({
    os: 'mock-os',
    arch: 'mock-arch',
    goVersion: 'go1.25.0',
    version: APP_VERSION,
  });
}

function getSystemResources(_ctx: MockGatewayContext): Promise<SystemResourceInfo> {
  return Promise.resolve({
    cpuCores: 8,
    cpuUsage: 15,
    totalMemoryGB: 16,
    freeMemoryGB: 12,
  });
}

function greet(_ctx: MockGatewayContext, name: string): Promise<string> {
  return Promise.resolve(`Hello ${name}!`);
}

function setInitialFile(ctx: MockGatewayContext, filePath: string): Promise<void> {
  ctx.initialFile = filePath;
  return Promise.resolve();
}

function fetchDockerHubPopular(_ctx: MockGatewayContext): Promise<string> {
  return Promise.resolve(JSON.stringify({
    results: [
      { name: 'nginx', description: 'Official build of Nginx.' },
      { name: 'redis', description: 'In-memory data structure store' },
    ],
  }));
}

function fetchDockerHubTags(_ctx: MockGatewayContext, _imageName: string): Promise<string> {
  return Promise.resolve(JSON.stringify({
    results: [{ name: 'latest' }, { name: 'alpine' }],
  }));
}

function searchDockerHub(_ctx: MockGatewayContext, query: string): Promise<string> {
  return Promise.resolve(JSON.stringify({
    results: [{ repo_name: query, short_description: `Mock query: ${query}` }],
  }));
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
