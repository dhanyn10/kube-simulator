import React from 'react';
import { Activity, Edit2 } from 'lucide-react';
import { classNames } from '@/lib/utils';

export interface InteractiveTrafficChartHeaderProps {
  readonly name: string;
  readonly colorMode: string;
  readonly isDark: boolean;
  readonly values: number[];
  readonly onUpdateName: (newName: string) => void;
}

export const InteractiveTrafficChartHeader: React.FC<InteractiveTrafficChartHeaderProps> = ({
  name,
  colorMode,
  isDark,
  values,
  onUpdateName,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3 mb-3 px-1">
    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
      <Activity size={18} className="text-blue-500 shrink-0" />
      <div className="flex items-center gap-1.5 flex-1">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 shrink-0">
          Profile:
        </span>
        <div className="relative flex-1 max-w-sm flex items-center">
          <input
            type="text"
            value={name}
            onChange={(e) => onUpdateName(e.target.value)}
            className={classNames(
              "w-full px-2.5 py-1 rounded-lg border text-xs font-bold text-blue-400 outline-none transition-all focus:ring-2 focus:ring-blue-500/50",
              colorMode === 'dark' ? "bg-slate-900 border-slate-700" : "bg-white border-slate-300"
            )}
          />
          <Edit2 size={13} className="absolute right-2.5 text-slate-400 pointer-events-none" />
        </div>
      </div>
    </div>

    <div className="flex items-center gap-4 text-xs font-mono font-semibold">
      <span className={classNames(isDark ? "text-slate-400" : "text-slate-500")}>
        Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{Math.min(...values).toLocaleString()}</strong>
      </span>
      <span className={classNames(isDark ? "text-slate-400" : "text-slate-500")}>
        Peak: <strong className="text-blue-500">{Math.max(...values).toLocaleString()}</strong> users
      </span>
    </div>
  </div>
);
