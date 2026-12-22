import { memo, type ReactNode } from 'react';
import { classNames } from '@/lib/utils';

export interface SystemMonitorPanelCardProps {
  isDark?: boolean;
  headerLeft: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Styled card panel for system-monitor page sections (header + children + optional footer).
 */
export const SystemMonitorPanelCard = memo(({
  isDark = true,
  headerLeft,
  headerRight,
  children,
  footer,
  className,
}: SystemMonitorPanelCardProps) => (
  <div
    className={classNames(
      'p-3 sm:p-4 min-w-0 rounded-lg border flex flex-col gap-3 transition-colors',
      isDark ? 'bg-[#181b1f] border-[#22252b] text-slate-200' : 'bg-white border-slate-200 text-slate-800',
      className
    )}
  >
    <div className={classNames("flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-2 border-b", isDark ? "border-slate-800/60" : "border-slate-200")}>
      {headerLeft}
      {headerRight}
    </div>
    {children}
    {footer}
  </div>
));

SystemMonitorPanelCard.displayName = 'SystemMonitorPanelCard';
