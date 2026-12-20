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

  it('sets an error when storage info cannot be loaded', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockRejectedValue(new Error('read-fail'));

    const { result } = renderHook(() => useLogRetentionSettings(true));

    await waitFor(() => expect(result.current.error).toContain('Could not read log storage'));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.storageInfo).toBeNull();
  });

  it('falls back to defaults when the backend returns no info', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue(null as any);

    const { result } = renderHook(() => useLogRetentionSettings(true));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // No info applied, so the draft values stay at their defaults.
    expect(result.current.storageInfo).toBeNull();
    expect(result.current.retentionDays).toBe(14);
    expect(result.current.maxTotalBytes).toBe(LOG_STORAGE_CEILING_BYTES);
  });

  it('clamps via setMaxTotalBytes and reports save failures', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 0,
      maxTotalBytes: LOG_STORAGE_CEILING_BYTES,
      ceilingBytes: LOG_STORAGE_CEILING_BYTES,
      retentionDays: 14,
      logDirectory: '/tmp/logs',
    });
    vi.spyOn(gateway, 'setLogRetentionDays').mockRejectedValue(new Error('save-fail'));

    const { result } = renderHook(() => useLogRetentionSettings(true));
    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());

    // Direct byte setter still clamps to the ceiling.
    act(() => result.current.setMaxTotalBytes(LOG_STORAGE_CEILING_BYTES * 4));
    expect(result.current.maxTotalBytes).toBe(LOG_STORAGE_CEILING_BYTES);

    await act(async () => {
      await result.current.save();
    });

    expect(result.current.error).toContain('Could not save');
    expect(result.current.isSaving).toBe(false);
  });

  it('applies a fallback ceiling when the backend reports zero ceilingBytes', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 0,
      maxTotalBytes: 0,
      ceilingBytes: 0,
      retentionDays: 0,
      logDirectory: '/tmp/logs',
    });

    const { result } = renderHook(() => useLogRetentionSettings(true));

    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());
    expect(result.current.ceilingBytes).toBe(LOG_STORAGE_CEILING_BYTES);
    // retentionDays clamp keeps the minimum of 1 day.
    expect(result.current.retentionDays).toBe(1);
    // maxTotalBytes of 0 clamps up to the ceiling.
    expect(result.current.maxTotalBytes).toBe(LOG_STORAGE_CEILING_BYTES);
  });

  it('reports purge failures', async () => {
    vi.spyOn(gateway, 'getLogStorageInfo').mockResolvedValue({
      retainedBytes: 0,
      maxTotalBytes: LOG_STORAGE_CEILING_BYTES,
      ceilingBytes: LOG_STORAGE_CEILING_BYTES,
      retentionDays: 14,
      logDirectory: '/tmp/logs',
    });
    vi.spyOn(gateway, 'purgeAllLogs').mockRejectedValue(new Error('purge-fail'));

    const { result } = renderHook(() => useLogRetentionSettings(true));
    await waitFor(() => expect(result.current.storageInfo).not.toBeNull());

    await act(async () => {
      await result.current.purge();
    });

    expect(result.current.error).toContain('Could not clear the log files');
    expect(result.current.isSaving).toBe(false);
  });
});
