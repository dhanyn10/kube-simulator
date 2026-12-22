import { Activity } from 'lucide-react';
import { cn } from '@/lib/utils';

export const SystemMonitorEmptyState = ({ isDark }: { isDark: boolean }) => (
  <div className={cn(
    "h-64 flex flex-col items-center justify-center gap-3 border border-dashed rounded-lg",
    isDark ? "border-slate-800 text-slate-500" : "border-slate-300 text-slate-600"
  )}>
    <Activity size={36} strokeWidth={1.5} className={isDark ? "text-blue-500/60" : "text-blue-600/70"} />
    <p className="text-sm font-medium uppercase tracking-widest font-mono">Waiting for simulation data...</p>
  </div>
);
