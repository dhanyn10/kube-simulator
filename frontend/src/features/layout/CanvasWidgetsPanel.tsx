import { Activity, Info, Monitor } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { ResourceBudget } from '@/features/monitoring/ResourceBudget';

interface CanvasWidgetsPanelProps {
  nodes: any[];
  colorMode: 'dark' | 'light';
  visibleWidgets: string[];
}

/**
 * Canvas widgets panel (Hardware Budget, etc.) for the right sidebar: shows/hides
 * widgets based on `visibleWidgets` and renders widget sections.
 *
 * @param props - `CanvasWidgetsPanelProps` (nodes, colorMode, visibleWidgets).
 * @returns Widgets panel JSX.
 */
export const CanvasWidgetsPanel = ({ nodes, colorMode, visibleWidgets }: CanvasWidgetsPanelProps) => {
  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Hardware Budget Widget */}
      {visibleWidgets.includes('hardware-budget') && (
        <div className="space-y-4 animate-in slide-in-from-top-4 duration-300">
          <div className="flex items-center gap-3 pb-2 border-b border-slate-800/50">
            <div className={classNames(
              "p-2 rounded-lg",
              colorMode === 'dark' ? "bg-slate-800 text-emerald-400" : "bg-slate-100 text-emerald-600"
            )}>
              <Activity size={16} />
            </div>
            <div>
              <h3 className="text-eyebrow">Hardware Budget</h3>
              <p className="text-[9px] text-slate-500 font-medium">Host resource tracking</p>
            </div>
          </div>
          <div className={classNames(
            "right-sidebar-card",
            colorMode === 'dark' ? "bg-slate-950/30 border-slate-800/50" : "bg-slate-50/50 border-slate-100"
          )}>
            <ResourceBudget />
          </div>
        </div>
      )}

      {/* Statistics Widget */}
      {visibleWidgets.includes('object-stats') && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-3 pb-2 border-b border-slate-800/50">
            <div className={classNames(
              "p-2 rounded-lg",
              colorMode === 'dark' ? "bg-slate-800 text-violet-400" : "bg-slate-100 text-violet-600"
            )}>
              <Info size={16} />
            </div>
            <div>
              <h3 className="text-eyebrow">Object Statistics</h3>
              <p className="text-[9px] text-slate-500 font-medium">Visual status tracking</p>
            </div>
          </div>

          <div className={classNames(
            "right-sidebar-stat-card",
            colorMode === 'dark' ? "bg-slate-950/30 border-slate-800/50" : "bg-slate-50/50 border-slate-100"
          )}>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Active Objects</span>
            <div className={classNames(
              "px-2 py-0.5 rounded text-[10px] font-mono font-bold",
              colorMode === 'dark' ? "bg-blue-500/10 text-blue-400" : "bg-blue-50 text-blue-600"
            )}>
              {nodes.length}
            </div>
          </div>
        </div>
      )}

      {!visibleWidgets.length && (
        <div className="h-full flex flex-col items-center justify-center text-center space-y-4 pt-12 opacity-50">
          <Monitor size={48} className="text-slate-500" />
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Canvas Info</p>
            <p className="text-[9px] text-slate-500 max-w-[180px]">Enable widgets from the dropdown menu to see hardware and status info.</p>
          </div>
        </div>
      )}
    </div>
  );
};
