import { ReactNode, memo } from 'react';
import { classNames } from '@/lib/utils';

interface SystemMonitorStatCardProps {
  title: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  icon: ReactNode;
  sparklineData?: number[];
  threshold?: 'normal' | 'warning' | 'critical';
  colorMode?: 'dark' | 'light';
}

const getThresholdStyles = (
  threshold: 'normal' | 'warning' | 'critical',
  isDark: boolean
): { text: string; stroke: string } => {
  if (isDark) {
    if (threshold === 'critical') return { text: 'text-rose-400', stroke: '#ef4444' };
    if (threshold === 'warning') return { text: 'text-amber-400', stroke: '#f59e0b' };
    return { text: 'text-emerald-400', stroke: '#10b981' };
  }

  if (threshold === 'critical') return { text: 'text-rose-700', stroke: '#dc2626' };
  if (threshold === 'warning') return { text: 'text-amber-700', stroke: '#d97706' };
  return { text: 'text-emerald-700', stroke: '#059669' };
};

export const SystemMonitorStatCard = memo(({
  title,
  value,
  unit,
  subtitle,
  icon,
  sparklineData = [],
  threshold = 'normal',
  colorMode = 'dark',
}: SystemMonitorStatCardProps) => {
  const isDark = colorMode === 'dark';

  const { text: thresholdColor, stroke: strokeColor } = getThresholdStyles(threshold, isDark);

  const sparklineSlice = sparklineData.length > 30 ? sparklineData.slice(-30) : sparklineData;
  const sparklineMax = sparklineSlice.length > 0 ? Math.max(100, ...sparklineSlice) : 100;
  const sparklinePoints = sparklineSlice.length > 1
    ? sparklineSlice
        .map((val, idx) => {
          const x = (idx / (sparklineSlice.length - 1)) * 120;
          const y = 30 - Math.min(26, (val / sparklineMax) * 26);
          return `${x},${y}`;
        })
        .join(' ')
    : '';

  return (
    <div
      className={classNames(
        'p-3 sm:p-3.5 min-w-0 rounded-lg border flex flex-col justify-between relative overflow-hidden transition-all',
        isDark ? 'bg-[#181b1f] border-[#22252b]' : 'bg-white border-slate-200'
      )}
    >
      {/* Top Header */}
      <div className={classNames("flex items-center justify-between gap-2 min-w-0", isDark ? "text-slate-400" : "text-slate-600")}>
        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider font-mono truncate">{title}</span>
        <div className="opacity-70 shrink-0">{icon}</div>
      </div>

      {/* Main Metric Value */}
      <div className="my-2 flex items-baseline gap-1.5 min-w-0">
        <span className={classNames('text-xl sm:text-2xl font-bold font-mono tracking-tight truncate', thresholdColor)}>
          {value}
        </span>
        {unit && <span className={classNames("text-xs font-mono shrink-0", isDark ? "text-slate-400" : "text-slate-600")}>{unit}</span>}
      </div>

      {/* Subtitle & Sparkline Footer */}
      <div className={classNames("flex items-end justify-between gap-2 pt-1 border-t min-w-0", isDark ? "border-slate-800/40" : "border-slate-200")}>
        <span className={classNames("text-[10px] truncate min-w-0 font-mono", isDark ? "text-slate-400" : "text-slate-600")}>{subtitle}</span>
        {sparklinePoints && (
          <svg aria-hidden="true" className="w-[56px] sm:w-[80px] h-[24px] shrink-0 overflow-visible" viewBox="0 0 120 30">
            <polyline
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparklinePoints}
            />
          </svg>
        )}
      </div>
    </div>
  );
});
