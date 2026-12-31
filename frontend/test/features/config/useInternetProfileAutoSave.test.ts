import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInternetProfileAutoSave } from '@/features/config/useInternetProfileAutoSave';
import { MockBackendGateway, setBackendGateway, resetBackendGateway } from '@/gateway';
import type { InternetProfileItem } from '@/features/ui/kubechart';

const baseProfile: InternetProfileItem = {
  name: 'Profile A',
  hourly: { '00:00': 1500 },
};

const makeParams = (overrides: Record<string, unknown> = {}) => ({
  activeProfileName: '',
  detailProfile: baseProfile,
  viewMode: 'details' as const,
  detailNameConflict: false,
  onDetailProfileNameSaved: vi.fn(),
  fetchProfiles: vi.fn().mockResolvedValue(undefined),
  performUpdate: vi.fn(),
  ...overrides,
});

describe('useInternetProfileAutoSave edge branches', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  afterEach(() => {
    resetBackendGateway();
    vi.useRealTimers();
  });

  it('clears an existing saved-status timer when overlapping auto-saves finish out of order', async () => {
    let resolveSave!: (value: boolean) => void;
    const pendingSave = new Promise<boolean>((resolve) => {
      resolveSave = resolve;
    });
    vi.spyOn(gateway, 'saveInternetProfile').mockReturnValue(pendingSave);

    const params = makeParams();
    const { result, unmount } = renderHook(() => useInternetProfileAutoSave(params));

    act(() => {
      result.current.handleManualAutoSave();
      result.current.handleManualAutoSave();
    });

    await act(async () => {
      resolveSave(true);
      await pendingSave;
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(gateway.saveInternetProfile).toHaveBeenCalledTimes(2);
    expect(result.current.autoSaveStatus).toBe('saved');
    unmount();
  });

  it('skips persistence when the debounced detail payload matches the last saved payload', async () => {
    vi.useFakeTimers();
    const saveSpy = vi.spyOn(gateway, 'saveInternetProfile');
    const params = makeParams();
    const { result, rerender, unmount } = renderHook(
      (props) => useInternetProfileAutoSave(props),
      { initialProps: params }
    );

    await act(async () => {
      result.current.handleManualAutoSave();
      await Promise.resolve();
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);

    rerender({ ...params, detailProfile: { ...baseProfile, hourly: { ...baseProfile.hourly } } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    unmount();
  });
});
