import type { ReactNode } from 'react';
import type { Node } from '@xyflow/react';
import { Activity, AlertTriangle, ZapOff } from 'lucide-react';
import { formatCPU, formatMemory } from '@/lib/utils';
import type { SimulationMetricPoint } from '@/store/types';
import { LineChart, LINE_CHART_MAX_POINTS } from './LineChart';

interface MonitoringWorkloadListProps {
  readonly workloads: readonly Node[];
  readonly simulationMetrics: Record<string, SimulationMetricPoint[]>;
}

/**
 * Scrollable workload list of the floating monitoring dashboard, with per-workload
 * CPU/memory line charts and throttle/OOM alert badges.
 */
export const MonitoringWorkloadList = ({ workloads, simulationMetrics }: MonitoringWorkloadListProps) => {
  if (workloads.length === 0) {
    return (
      <div className="h-40 flex flex-col items-center justify-center text-slate-500 gap-2">
        <Activity size={24} className="opacity-20" />
        <p className="text-[10px] uppercase font-bold tracking-tight">No deployments detected</p>
      </div>
    );
  }

  return (
    <>
      {workloads.map(dep => {
        const points = simulationMetrics[dep.id] || [];
        const lastPoint = points.at(-1);
        const recentPoints = points.length > LINE_CHART_MAX_POINTS
          ? points.slice(-LINE_CHART_MAX_POINTS)
          : points;

        const cpuData = recentPoints.map(p => p.cpuPercent);
        const memData = recentPoints.map(p => p.memoryPercent);

        return (
          <div key={dep.id} className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-700/30 pb-1">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-violet-500" />
                <span className="text-[11px] font-mono font-bold text-violet-400">{dep.data.label as ReactNode}</span>
                {lastPoint?.isThrottled && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 animate-pulse">
                    <ZapOff size={10} />
                    <span className="text-[8px] font-bold uppercase">Throttled</span>
                  </div>
                )}
                {lastPoint?.isOOM && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/20 text-red-500 animate-bounce">
                    <AlertTriangle size={10} />
                    <span className="text-[8px] font-bold uppercase">OOM Risk</span>
                  </div>
                )}
              </div>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
                {(dep.data.replicas || 1) as ReactNode} Replicas
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <LineChart
                data={cpuData}
                color="blue"
                label="CPU Usage"
                valueFormatter={formatCPU}
                limitValue={lastPoint?.cpuLimit}
                currentValue={lastPoint?.cpuValue}
                referenceValue={lastPoint?.cpuRequest}
                isAlert={Boolean(lastPoint?.isThrottled || lastPoint?.isOOM)}
              />
              <LineChart
                data={memData}
                color="purple"
                label="Memory Usage"
                valueFormatter={formatMemory}
                limitValue={lastPoint?.memoryLimit}
                currentValue={lastPoint?.memoryValue}
                referenceValue={lastPoint?.memoryRequest}
                isAlert={Boolean(lastPoint?.isThrottled || lastPoint?.isOOM)}
              />
            </div>
          </div>
        );
      })}
    </>
  );
};
