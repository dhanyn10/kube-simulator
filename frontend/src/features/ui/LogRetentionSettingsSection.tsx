import React from 'react';
import { Database, RefreshCw, Trash2, HardDrive } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  MAX_LOG_RETENTION_DAYS,
  MIN_LOG_RETENTION_DAYS,
  bytesToMegabytes,
  formatBytes,
  getLogUsageBarClass,
} from '@/features/logging/logRetentionHelpers';
import { useLogRetentionSettings } from '@/features/logging/useLogRetentionSettings';
import { DEFAULT_SYNTHETIC_LOG_THROTTLE_MS } from '@/features/logging/logThrottle';

export interface LogRetentionSettingsSectionProps {
  readonly colorMode: 'dark' | 'light';
  readonly isActive?: boolean;
  /** Current stream-throttle window in milliseconds. */
  readonly throttleMs?: number;
  /** Updates the stream-throttle window (clamped to 1-5 s upstream). */
  readonly setThrottleMs?: (ms: number) => void;
}

/**
 * Settings > Logs panel. Shows current on-disk log usage against the active cap
 * and lets the user adjust the retention window (days) and the combined log size
 * cap. The cap is bounded by a hard 1 GiB ceiling enforced by the backend.
 */
export const LogRetentionSettingsSection: React.FC<LogRetentionSettingsSectionProps> = ({
  colorMode,
  isActive = true,
  throttleMs = DEFAULT_SYNTHETIC_LOG_THROTTLE_MS,
  setThrottleMs,
}) => {
  const {
    storageInfo,
    isLoading,
    isSaving,
    retentionDays,
    maxTotalBytes,
    ceilingBytes,
    error,
    usagePercent,
    setRetentionDays,
    setMaxTotalMegabytes,
    refresh,
    save,
    purge,
  } = useLogRetentionSettings(isActive);

  const isDark = colorMode === 'dark';
  const cardClass = isDark
    ? 'p-3 rounded-xl border bg-slate-900 border-slate-800'
    : 'p-3 rounded-xl border bg-white border-slate-200';
  const ceilingMegabytes = bytesToMegabytes(ceilingBytes);
  const capMegabytes = Math.min(bytesToMegabytes(maxTotalBytes), ceilingMegabytes);

  return (
    <div className="space-y-4" data-testid="log-retention-section">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardDrive size={15} className="text-blue-500" />
          <span className="text-xs font-bold uppercase text-slate-400 tracking-wider">Log Storage</span>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={isLoading}
          className="flex items-center gap-1 text-xs font-bold text-blue-500 hover:text-blue-400 disabled:opacity-50"
          data-testid="log-retention-refresh"
        >
          <RefreshCw size={12} className={isLoading ? 'animate-spin' : undefined} /> Refresh
        </button>
      </div>

      {/* Usage meter */}
      <div className={cardClass} data-testid="log-usage-card">
        <div className="flex items-center justify-between text-xs font-semibold mb-2">
          <span className="opacity-70">Disk usage</span>
          <span data-testid="log-usage-labels">
            {formatBytes(storageInfo?.retainedBytes ?? 0)} / {formatBytes(maxTotalBytes)}
          </span>
        </div>
        <div className={classNames('h-2 w-full overflow-hidden rounded-full', isDark ? 'bg-slate-800' : 'bg-slate-200')}>
          <div
            className={classNames('h-full rounded-full transition-all', getLogUsageBarClass(usagePercent))}
            style={{ width: `${usagePercent}%` }}
            data-testid="log-usage-bar"
          />
        </div>
        <p className="mt-2 text-[10px] opacity-50 break-all" data-testid="log-directory">
          {storageInfo?.logDirectory || '—'}
        </p>
      </div>

      {/* Stream log throttle */}
      <div className={cardClass}>
        <label htmlFor="log-stream-throttle" className="flex items-center justify-between text-xs font-semibold">
          <span>Stream log throttle</span>
          <span className="tabular-nums" data-testid="log-throttle-value">{Math.round(throttleMs / 1000)}s</span>
        </label>
        <input
          id="log-stream-throttle"
          type="range"
          min={1}
          max={5}
          step={1}
          value={Math.round(throttleMs / 1000)}
          onChange={(event) => setThrottleMs?.(Number(event.target.value) * 1000)}
          className="w-full mt-2 accent-blue-500"
          data-testid="log-stream-throttle-slider"
        />
        <p className="mt-1 text-[10px] opacity-50">
          Minimum gap between identical simulation log lines in the UI. Different messages and warnings always show; the audit log stays complete.
        </p>
      </div>

      {/* Retention window */}
      <div className={cardClass}>
        <label htmlFor="log-retention-days" className="flex items-center justify-between text-xs font-semibold">
          <span>Retention window</span>
          <span className="tabular-nums" data-testid="log-retention-days-value">{retentionDays} day{retentionDays === 1 ? '' : 's'}</span>
        </label>
        <input
          id="log-retention-days"
          type="range"
          min={MIN_LOG_RETENTION_DAYS}
          max={MAX_LOG_RETENTION_DAYS}
          step={1}
          value={retentionDays}
          onChange={(event) => setRetentionDays(Number(event.target.value))}
          className="w-full mt-2 accent-blue-500"
          data-testid="log-retention-days-slider"
        />
        <p className="mt-1 text-[10px] opacity-50">Older log files are deleted automatically after this window.</p>
      </div>

      {/* Size cap */}
      <div className={cardClass}>
        <label htmlFor="log-size-cap" className="flex items-center justify-between text-xs font-semibold">
          <span>Maximum total size</span>
          <span className="tabular-nums" data-testid="log-size-cap-value">{capMegabytes} MB</span>
        </label>
        <input
          id="log-size-cap"
          type="range"
          min={1}
          max={ceilingMegabytes}
          step={1}
          value={capMegabytes}
          onChange={(event) => setMaxTotalMegabytes(Number(event.target.value))}
          className="w-full mt-2 accent-blue-500"
          data-testid="log-size-cap-slider"
        />
        <p className="mt-1 text-[10px] opacity-50">
          Hard cap of {formatBytes(ceilingBytes)} (1 GB). Oldest log files are removed first when the cap is reached.
        </p>
      </div>

      {error && (
        <p className="text-[11px] font-semibold text-rose-500" data-testid="log-retention-error">{error}</p>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void purge()}
          disabled={isSaving}
          className={classNames(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-50',
            isDark
              ? 'bg-rose-950/40 text-rose-400 border border-rose-900/60 hover:bg-rose-950/70'
              : 'bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100'
          )}
          data-testid="log-purge-btn"
        >
          <Trash2 size={13} /> Clear logs
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={isSaving || isLoading}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/10 disabled:opacity-50"
          data-testid="log-retention-save"
        >
          <Database size={13} /> {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
};
