import { classNames } from '@/lib/utils';
import { APP_VERSION } from '@/constants/config';
import { Activity, X, Cpu, Database, ExternalLink } from 'lucide-react';
import { useMonitoringDashboardHandler } from './useMonitoringDashboard';
import { MonitoringWorkloadList } from './MonitoringWorkloadList';

const getDashboardPanelClass = (isOverloaded: boolean, isDark: boolean): string => {
  if (isOverloaded) {
    return "bg-red-950/95 border-red-500 shadow-red-900/50";
  }
  return isDark ? "bg-slate-900/95 border-slate-700" : "bg-white/95 border-slate-200";
};

const getDashboardHeaderClass = (isOverloaded: boolean, isDark: boolean): string => {
  if (isOverloaded) {
    return "bg-red-900/70 border-red-700";
  }
  return isDark ? "bg-slate-800/60 border-slate-700/50" : "bg-slate-100 border-slate-200";
};

/**
 * Main monitoring dashboard: SystemMonitorPanelCard grid or legacy monitoring view,
 * with open/close controls and store state (position, simulation state).
 */
export const MonitoringDashboard = () => {
  const {
    isMonitoringOpen,
    setMonitoringOpen,
    isMonitoringDetached,
    simulationMetrics,
    colorMode,
    position,
    dashboardRef,
    workloads,
    isSimulating,
    clusterCpuAvg,
    clusterMemAvg,
    isOverloaded,
    handleDetach,
    handleMouseDown,
  } = useMonitoringDashboardHandler();

  if (!isMonitoringOpen || isMonitoringDetached) return null;

  const isDark = colorMode === 'dark';
  const panelClass = getDashboardPanelClass(isOverloaded, isDark);
  const headerClass = getDashboardHeaderClass(isOverloaded, isDark);

  return (
    <div
      ref={dashboardRef}
      style={{ left: position.x, top: position.y }}
      className={classNames(
        "fixed w-[420px] rounded-xl shadow-2xl border z-[500] flex flex-col overflow-hidden backdrop-blur-md transition-colors",
        panelClass
      )}
    >
      {/* Header / Drag Handle */}
      <div className={classNames(
          "h-10 flex items-center justify-between border-b select-none",
          headerClass
        )}>
        <button
          type="button"
          onMouseDown={handleMouseDown}
          className="flex-1 h-full px-4 flex items-center gap-2 cursor-move select-none outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-blue-500/50"
          aria-label="Drag to move dashboard"
        >
          <Activity size={14} className={isOverloaded ? "text-red-300 animate-pulse" : "text-blue-500"} />
          <span className="text-[11px] font-bold uppercase tracking-widest font-mono">
            {isOverloaded ? 'System Overloaded' : 'System Monitoring'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMonitoringOpen(false)}
          className="p-1 mr-3 hover:bg-red-500 hover:text-white rounded transition-colors shrink-0"
          aria-label="Close dashboard"
        >
          <X size={14} />
        </button>
      </div>

      {/* Task Manager Real-Time Quick Stats Banner */}
      <div className={classNames(
        "px-4 py-2 border-b flex items-center justify-between text-[10px] font-mono select-none",
        colorMode === 'dark' ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"
      )}>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 font-bold">
            <span className={classNames(
              "w-2 h-2 rounded-full",
              isSimulating ? "bg-emerald-400 animate-ping" : "bg-slate-500"
            )} />
            {isSimulating ? "LIVE" : "IDLE"}
          </span>
          <span className="text-slate-400">
            CPU: <b className="text-blue-400">{clusterCpuAvg}%</b>
          </span>
          <span className="text-slate-400">
            MEM: <b className="text-purple-400">{clusterMemAvg}%</b>
          </span>
        </div>
        <button
          type="button"
          onClick={handleDetach}
          className={classNames(
            "flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors border",
            colorMode === 'dark'
              ? "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300"
          )}
          title="Open in separate window"
        >
          <ExternalLink size={9} />
          Detach
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 max-h-[500px] custom-scrollbar">
        <MonitoringWorkloadList workloads={workloads} simulationMetrics={simulationMetrics} />
      </div>

      {/* Footer */}
      <div className={classNames(
        "h-8 px-4 flex items-center justify-between border-t text-[8px] font-mono uppercase",
        colorMode === 'dark' ? "bg-slate-900 border-slate-800 text-slate-500" : "bg-slate-50 border-slate-200 text-slate-400"
      )}>
        <div className="flex gap-4">
          <span className="flex items-center gap-1"><Cpu size={8} /> Real-time tracking</span>
          <span className="flex items-center gap-1"><Database size={8} /> HPA Sync: Active</span>
        </div>
        <span>v{APP_VERSION}-mon</span>
      </div>
    </div>
  );
};
