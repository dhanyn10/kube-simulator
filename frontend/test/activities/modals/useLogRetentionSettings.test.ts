import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { setBackendGateway, MockBackendGateway } from '@/gateway';
import { useLogRetentionSettings } from '@/activities/modals/useLogRetentionSettings';
import { LOG_STORAGE_CEILING_BYTES } from '@/activities/modals/logRetentionHelpers';

describe('useLogRetentionSettings', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  it('loads storage info and syncs draft values', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 512 * 1024 * 1024,
      maxTotalBytes: LOG_STORAGE_CEILING_BYTES,
      ceilingBytes: LOG_STORAGE_CEILING_BYTES,
      retentionDays: 21,
      logDirectory: '/tmp/logs',
    });

    const { result } = renderHook(() => useLogRetentionSettings(true));

    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());
    expect(result.current.retentionDays).toBe(21);
    expect(result.current.maxTotalBytes).toBe(LOG_STORAGE_CEILING_BYTES);
    expect(result.current.usagePercent).toBeCloseTo(50, 5);
  });

  it('clamps draft cap to the ceiling and saves through the gateway', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 0,
      maxTotalBytes: LOG_STORAGE_CEILING_BYTES,
      ceilingBytes: LOG_STORAGE_CEILING_BYTES,
      retentionDays: 14,
      logDirectory: '/tmp/logs',
    });
    const setDays = vi.spyOn(gateway, 'setLogRetentionDays').mockResolvedValue(true);
    const setBytes = vi.spyOn(gateway, 'setLogMaxTotalBytes').mockResolvedValue(true);

    const { result } = renderHook(() => useLogRetentionSettings(true));
    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());

    act(() => {
      result.current.setMaxTotalMegabytes(999999); // above 1 GiB ceiling
      result.current.setRetentionDays(7);
    });

    expect(result.current.maxTotalBytes).toBe(LOG_STORAGE_CEILING_BYTES);
    expect(result.current.retentionDays).toBe(7);

    await act(async () => {
      await result.current.save();
    });

    expect(setDays).toHaveBeenCalledWith(7);
    expect(setBytes).toHaveBeenCalledWith(LOG_STORAGE_CEILING_BYTES);
  });

  it('purges logs and refreshes usage', async () => {
    const info = vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 1024,
      maxTotalBytes: LOG_STORAGE_CEILING_BYTES,
      ceilingBytes: LOG_STORAGE_CEILING_BYTES,
      retentionDays: 14,
      logDirectory: '/tmp/logs',
    });
    const purge = vi.spyOn(gateway, 'purgeAllLogs').mockResolvedValue(3);

    const { result } = renderHook(() => useLogRetentionSettings(true));
    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());

    await act(async () => {
      await result.current.purge();
    });

    expect(purge).toHaveBeenCalled();
    expect(info).toHaveBeenCalledTimes(2); // initial load + post-purge refresh
  });

  it('does not load when inactive', async () => {
    const info = vi.spyOn(gateway, 'getLogStorageInfo');
    renderHook(() => useLogRetentionSettings(false));
    await new Promise((r) => setTimeout(r, 10));
    expect(info).not.toHaveBeenCalled();
  });
});
