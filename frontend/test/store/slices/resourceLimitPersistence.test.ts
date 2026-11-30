import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { loadResourceLimitsFromLocal } = vi.hoisted(() => ({
  loadResourceLimitsFromLocal: vi.fn(),
}));

vi.mock('@/storage/resourceLimitStorage', () => ({
  loadResourceLimitsFromLocal,
  saveResourceLimitsToLocal: vi.fn().mockResolvedValue(true),
  persistResourceLimitItem: vi.fn().mockResolvedValue([]),
  removeResourceLimitFromLocal: vi.fn().mockResolvedValue([]),
}));

import { useFlowStore } from '@/store';

describe('resource limit persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
