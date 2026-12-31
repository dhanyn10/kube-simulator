import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  loadResourceLimitsFromLocal,
  loadHpasFromLocal,
  loadVpasFromLocal,
} = vi.hoisted(() => ({
  loadResourceLimitsFromLocal: vi.fn(),
  loadHpasFromLocal: vi.fn(),
  loadVpasFromLocal: vi.fn(),
}));

vi.mock('@/storage/resourceLimitStorage', () => ({
  RESOURCE_LIMITS_STORAGE_KEY: 'kube_simulator_resource_limits',
  RESOURCE_LIMITS_SETTING_KEY: 'kube_resource_limits_data',
  loadResourceLimitsFromLocal,
  saveResourceLimitsToLocal: vi.fn().mockResolvedValue(true),
  persistResourceLimitItem: vi.fn().mockResolvedValue([]),
  removeResourceLimitFromLocal: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/storage/hpaStorage', () => ({
  HPAS_STORAGE_KEY: 'kube_simulator_hpas',
  HPAS_SETTING_KEY: 'kube_hpas_data',
  loadHpasFromLocal,
  saveHpasToLocal: vi.fn().mockResolvedValue(true),
  persistHpaItem: vi.fn().mockResolvedValue([]),
  removeHpaFromLocal: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/storage/vpaStorage', () => ({
  VPAS_STORAGE_KEY: 'kube_simulator_vpas',
  VPAS_SETTING_KEY: 'kube_vpas_data',
  loadVpasFromLocal,
  saveVpasToLocal: vi.fn().mockResolvedValue(true),
  persistVpaItem: vi.fn().mockResolvedValue([]),
  removeVpaFromLocal: vi.fn().mockResolvedValue([]),
}));

import { useFlowStore } from '@/store';

describe('resource limit persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadResourceLimitsFromLocal.mockResolvedValue([]);
    loadHpasFromLocal.mockResolvedValue([]);
    loadVpasFromLocal.mockResolvedValue([]);
    (globalThis as any).go = {
      main: {
        App: {
          SaveSetting: vi.fn().mockResolvedValue(true),
          GetSetting: vi.fn().mockImplementation((key: string) => Promise.resolve(
            key === 'auto_saved_profile_content'
              ? JSON.stringify({
                nodes: [{
                  id: 'dep-1',
                  type: 'Deployment',
                  data: {
                    label: 'dep',
                    resourceLimits: [{
                      id: 'rl-1',
                      name: 'standard',
                      requestCpu: '250m',
                      limitCpu: '500m',
                      requestMemory: '256Mi',
                      limitMemory: '512Mi',
                    }],
                  },
                }],
                edges: [],
              })
              : ''
          )),
        },
      },
    };
    (globalThis as any).runtime = { EventsEmit: vi.fn() };
  });

  afterEach(() => {
    delete (globalThis as any).go;
    delete (globalThis as any).runtime;
  });

  it('loads the library and migrates legacy attached values on reload', async () => {
    loadResourceLimitsFromLocal.mockResolvedValue([{
      id: 'rl-1',
      name: 'standard',
      requestCpu: '250m',
      limitCpu: '500m',
      requestMemory: '256Mi',
      limitMemory: '512Mi',
    }]);
    useFlowStore.setState({ nodes: [], edges: [], savedResourceLimits: [] });

    useFlowStore.getState().loadSettingsJson();
    await vi.waitFor(() => {
      expect(useFlowStore.getState().savedResourceLimits).toHaveLength(1);
      expect(useFlowStore.getState().nodes).toHaveLength(1);
    });

    const item = useFlowStore.getState().savedResourceLimits[0];
    expect(item.cpuRequest).toBe('250m');
    expect(item.cpuLimit).toBe('500m');

    const nodeData = useFlowStore.getState().nodes[0].data as any;
    expect(nodeData.resourceLimitItemId).toBe('rl-1');
    expect(nodeData.cpuLimit).toBe('500m');
  });

  it('falls back to empty libraries when local loaders resolve undefined', async () => {
    loadResourceLimitsFromLocal.mockResolvedValue(undefined as any);
    loadHpasFromLocal.mockResolvedValue(undefined as any);
    loadVpasFromLocal.mockResolvedValue(undefined as any);
    (globalThis as any).go.main.App.GetSetting = vi.fn().mockResolvedValue('');
    useFlowStore.setState({ savedResourceLimits: [], savedHpas: [], savedVpas: [] });

    useFlowStore.getState().loadSettingsJson();
    await vi.waitFor(() => {
      expect(loadResourceLimitsFromLocal).toHaveBeenCalled();
      expect(loadHpasFromLocal).toHaveBeenCalled();
      expect(loadVpasFromLocal).toHaveBeenCalled();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useFlowStore.getState().savedResourceLimits).toEqual([]);
    expect(useFlowStore.getState().savedHpas).toEqual([]);
    expect(useFlowStore.getState().savedVpas).toEqual([]);
  });
});
