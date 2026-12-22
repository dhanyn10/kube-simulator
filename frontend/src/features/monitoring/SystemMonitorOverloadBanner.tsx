import { AlertTriangle } from 'lucide-react';
import { classNames } from '@/lib/utils';

export const SystemMonitorOverloadBanner = ({ isDark }: { isDark: boolean }) => (
  <div
    role="alert"
    className={classNames(
      'flex items-center gap-2 px-4 py-1.5 border-b text-[11px] font-mono font-bold uppercase tracking-wide',
      isDark
        ? 'bg-red-950/80 border-red-800 text-red-300'
        : 'bg-red-50 border-red-300 text-red-700'
    )}
  >
    <AlertTriangle size={13} className="shrink-0 animate-pulse" />
    Resource overload detected - simulation paused, charts kept open in red
  </div>
);
