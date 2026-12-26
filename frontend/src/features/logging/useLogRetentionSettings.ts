import { useCallback, useEffect, useState } from 'react';
import { getBackendGateway, type LogStorageInfo } from '@/gateway';
import { logger } from '@/features/logging/logger';
import {
  DEFAULT_LOG_RETENTION_DAYS,
  LOG_STORAGE_CEILING_BYTES,
  clampRetentionDays,
  clampStorageBytes,
  getLogUsagePercent,
  megabytesToBytes,
} from './logRetentionHelpers';

/** Result of {@link useLogRetentionSettings}. */
interface UseLogRetentionSettingsResult {
  /** Latest storage snapshot from the backend, or null before the first load. */
  storageInfo: LogStorageInfo | null;
  /** Whether a backend read is in flight. */
  isLoading: boolean;
  /** Whether a write or purge request is in flight. */
  isSaving: boolean;
  /** Selected retention window in days. */
  retentionDays: number;
  /** Selected combined-size cap in bytes. */
  maxTotalBytes: number;
  /** Hard ceiling for {@link maxTotalBytes}. */
  ceilingBytes: number;
  /** Human-readable error from the last failed operation, if any. */
  error: string | null;
  /** Percentage of the cap currently used (0-100). */
  usagePercent: number;
  /** Updates the pending retention window (clamped to the allowed range). */
  setRetentionDays: (days: number) => void;
  /** Updates the pending size cap in bytes (clamped to the ceiling). */
  setMaxTotalBytes: (bytes: number) => void;
  /** Updates the pending size cap from a megabyte value. */
  setMaxTotalMegabytes: (megabytes: number) => void;
  /** Reloads usage and limits from the backend. */
  refresh: () => Promise<void>;
  /** Persists the pending retention window and size cap. */
  save: () => Promise<void>;
  /** Deletes every managed log file and refreshes usage. */
  purge: () => Promise<void>;
}

/**
 * Hook backing the Settings > Logs retention panel.
 *
 * Loads the current on-disk log usage and retention limits, keeps local draft
 * values so the user can adjust them before saving, and persists changes through
 * the backend gateway. The size cap is always clamped to the backend ceiling
 * (1 GiB) so the UI can never request an unbounded log directory.
 *
 * @param isActive - When false the hook stays idle and performs no backend work.
 */
export const useLogRetentionSettings = (isActive = true): UseLogRetentionSettingsResult => {
  const [storageInfo, setStorageInfo] = useState<LogStorageInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [retentionDaysDraft, setRetentionDaysDraft] = useState(DEFAULT_LOG_RETENTION_DAYS);
  const [maxTotalBytesDraft, setMaxTotalBytesDraft] = useState(LOG_STORAGE_CEILING_BYTES);
  const [ceilingBytes, setCeilingBytes] = useState(LOG_STORAGE_CEILING_BYTES);
  const [error, setError] = useState<string | null>(null);

  const applyInfo = useCallback((info: LogStorageInfo) => {
    const ceiling = info.ceilingBytes > 0 ? info.ceilingBytes : LOG_STORAGE_CEILING_BYTES;
    setCeilingBytes(ceiling);
    setStorageInfo(info);
    setRetentionDaysDraft(clampRetentionDays(info.retentionDays));
    setMaxTotalBytesDraft(clampStorageBytes(info.maxTotalBytes, ceiling));
  }, []);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const info = await getBackendGateway().getLogStorageInfo();
      if (info) applyInfo(info);
    } catch (error) {
      logger.error('[LogRetention] Failed to load log storage info', error);
      setError('Could not read log storage information.');
    } finally {
      setIsLoading(false);
    }
  }, [applyInfo]);

  useEffect(() => {
    if (!isActive) return;
    void refresh();
  }, [isActive, refresh]);

  const setRetentionDays = useCallback((days: number) => {
    setRetentionDaysDraft(clampRetentionDays(days));
  }, []);

  const setMaxTotalBytes = useCallback((bytes: number) => {
    setMaxTotalBytesDraft(clampStorageBytes(bytes, ceilingBytes));
  }, [ceilingBytes]);

  const setMaxTotalMegabytes = useCallback((megabytes: number) => {
    setMaxTotalBytesDraft(clampStorageBytes(megabytesToBytes(megabytes), ceilingBytes));
  }, [ceilingBytes]);

  const save = useCallback(async () => {
    setIsSaving(true);
    setError(null);
    const gateway = getBackendGateway();
    try {
      await gateway.setLogRetentionDays(retentionDaysDraft);
      await gateway.setLogMaxTotalBytes(maxTotalBytesDraft);
      await refresh();
    } catch (error) {
      logger.error('[LogRetention] Failed to save log retention settings', error);
      setError('Could not save log retention settings.');
    } finally {
      setIsSaving(false);
    }
  }, [retentionDaysDraft, maxTotalBytesDraft, refresh]);

  const purge = useCallback(async () => {
    setIsSaving(true);
    setError(null);
    try {
      await getBackendGateway().purgeAllLogs();
      await refresh();
    } catch (error) {
      logger.error('[LogRetention] Failed to purge log files', error);
      setError('Could not clear the log files.');
    } finally {
      setIsSaving(false);
    }
  }, [refresh]);

  return {
    storageInfo,
    isLoading,
    isSaving,
    retentionDays: retentionDaysDraft,
    maxTotalBytes: maxTotalBytesDraft,
    ceilingBytes,
    error,
    usagePercent: getLogUsagePercent(storageInfo),
    setRetentionDays,
    setMaxTotalBytes,
    setMaxTotalMegabytes,
    refresh,
    save,
    purge,
  };
};

export { bytesToMegabytes } from './logRetentionHelpers';
