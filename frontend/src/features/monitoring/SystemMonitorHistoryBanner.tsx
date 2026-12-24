import { Database, RefreshCw } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface SystemMonitorHistoryBannerProps {
  readonly isDark: boolean;
  readonly runId: string;
  readonly pointCount: number;
  readonly isLoading: boolean;
  readonly onReload: () => void;
}

export const SystemMonitorHistoryBanner = ({
  isDark,
  runId,
  pointCount,
  isLoading,
  onReload,
}: SystemMonitorHistoryBannerProps) => (
  <div
    role="status"
    data-testid="system-monitor-history-banner"
    className={classNames(
      'flex items-center justify-between gap-3 px-4 py-1.5 border-b text-[10px] font-mono',
      isDark
        ? 'bg-indigo-950/60 border-indigo-800/60 text-indigo-300'
        : 'bg-indigo-50 border-indigo-200 text-indigo-800'
    )}
  >
    <span className="flex items-center gap-2 min-w-0">
      <Database size={12} className="shrink-0" />
      <span className="truncate">
        Showing saved run <strong className="font-bold">{runId}</strong> · {pointCount} points
      </span>
    </span>
    <button
      type="button"
      onClick={onReload}
      disabled={isLoading}
      className={classNames(
        'flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold uppercase tracking-wide transition-colors shrink-0 disabled:opacity-50',
        isDark
          ? 'border-indigo-700/70 hover:bg-indigo-500/20 text-indigo-300'
          : 'border-indigo-300 hover:bg-indigo-100 text-indigo-800'
      )}
    >
      <RefreshCw size={10} className={isLoading ? 'animate-spin' : ''} />
      Reload
    </button>
  </div>
);
