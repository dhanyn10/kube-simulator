import { describe, it, expect, vi, afterEach } from 'vitest';
import { restoreAutosaveItem, restoreProjectItem } from '@/features/layout/fileBackstageRestore';
import type { IBackendGateway } from '@/gateway';
import type { RecentFileItem } from '@/features/layout/fileBackstageTypes';
import { useFlowStore } from '@/store';

const item: RecentFileItem = {
  id: 1,
  name: 'autosave-test',
  location: 'local',
  fullPath: '/tmp/autosave-test',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('fileBackstageRestore edge branches', () => {
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;

  afterEach(() => {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('uses setTimeout fit-view fallback and empty edge defaults while hydrated node handlers resolve store state', async () => {
    vi.useFakeTimers();
    (globalThis as any).requestAnimationFrame = undefined;

    const payload = JSON.stringify({
      nodes: [{ id: 'node-1', type: 'Pod', data: { label: 'Pod 1' }, position: { x: 0, y: 0 } }],
    });
    const gateway = {
      getSetting: vi.fn().mockResolvedValue(payload),
      loadProject: vi.fn().mockResolvedValue({ content: payload }),
    } as unknown as IBackendGateway;

    const onCloseAutosave = vi.fn();
    const fitViewAutosave = vi.fn();
    await restoreAutosaveItem(gateway, item, onCloseAutosave, fitViewAutosave);
    expect(onCloseAutosave).toHaveBeenCalledTimes(1);
    expect(fitViewAutosave).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(fitViewAutosave).toHaveBeenCalledWith({ padding: 0.1, duration: 800 });
    useFlowStore.getState().nodes[0]?.data.onRename?.('renamed-auto');

    const onCloseProject = vi.fn();
    const fitViewProject = vi.fn();
    await restoreProjectItem(gateway, item, onCloseProject, fitViewProject);
    expect(onCloseProject).toHaveBeenCalledTimes(1);
    expect(fitViewProject).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(fitViewProject).toHaveBeenCalledWith({ padding: 0.1, duration: 800 });
    useFlowStore.getState().nodes[0]?.data.onRename?.('renamed-project');
  });
});
