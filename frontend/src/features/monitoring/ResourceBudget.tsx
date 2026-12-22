import { useMemo } from 'react';
import { useFlowStore } from '@/store';
import { formatCPU, formatMemory, classNames } from '@/lib/utils';
import { calculateResourceTotals } from './resourceBudgetHelpers';
import { MultiProgressBar } from './MultiProgressBar';
import { Cpu, Database, AlertCircle } from 'lucide-react';

/** Coerces an unknown value to a finite, non-negative number. */
const toFinite = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;

/** Returns `value` as a percentage of `limit`, or 0 when the limit is unusable. */
const percentOf = (value: number, limit: number): number =>
  limit > 0 ? Math.min(100, (value / limit) * 100) : 0;

/**
 * Resource budget panel: shows cluster-wide CPU/memory usage with a multi-segment progress bar.
 */
export const ResourceBudget = () => {
  const nodes = useFlowStore((state) => state.nodes);
  const systemResources = useFlowStore((state) => state.systemResources);
  const colorMode = useFlowStore((state) => state.colorMode);

  const totals = useMemo(() => calculateResourceTotals(nodes), [nodes]);

  if (!systemResources) return null;

  const totalMemGB = toFinite(systemResources.totalMemoryGB);
  const freeMemGB = Math.min(toFinite(systemResources.freeMemoryGB), totalMemGB);
  const usedMemGB = totalMemGB - freeMemGB;

  const cpuLimit = toFinite(systemResources.cpuCores) * 1000;
  const memLimit = totalMemGB * 1024;

  const usedMemMiB = usedMemGB * 1024;

  const k8sCpuReqPercent = percentOf(totals.cpuReq, cpuLimit);
  const k8sCpuLimPercent = percentOf(totals.cpuLim, cpuLimit);
  const k8sMemReqPercent = percentOf(totals.memReq, memLimit);
  const k8sMemLimPercent = percentOf(totals.memLim, memLimit);

  const totalCpuPercent = toFinite(systemResources.cpuUsage);
  const totalMemPercent = percentOf(usedMemMiB, memLimit);

  const isOverCpu = k8sCpuLimPercent > 90 || (totalCpuPercent > 0 && totalCpuPercent > 95);
  const isOverMem = k8sMemLimPercent > 90 || (totalMemPercent > 0 && totalMemPercent > 95);

  return (
    <div className="flex flex-col gap-4">
      {(isOverCpu || isOverMem) && (
        <div className="flex items-center justify-between bg-red-500/10 p-2 rounded-lg border border-red-500/20 animate-pulse">
          <span className="text-[9px] font-bold text-red-500 uppercase tracking-tight">System Overload!</span>
          <AlertCircle size={12} className="text-red-500" />
        </div>
      )}

      <div className="space-y-3">
        {/* CPU */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[10px] font-mono">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Cpu size={10} /> CPU Usage
            </span>
            <span className={classNames(totalCpuPercent + k8sCpuReqPercent > 90 ? "text-red-500 font-bold" : "text-slate-400")}>
              {Math.round(totalCpuPercent + k8sCpuReqPercent)}%
            </span>
          </div>
          <MultiProgressBar
            height="h-2"
            colorMode={colorMode}
            segments={[
              { value: totalCpuPercent, color: "bg-slate-500/40", title: "Current System Load" },
              { value: k8sCpuReqPercent, color: "bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]", title: `Predicted K8s: ${formatCPU(totals.cpuReq)}` },
              { value: Math.max(0, k8sCpuLimPercent - k8sCpuReqPercent), color: "bg-red-500/30 border-l border-red-500/20", title: "Potential Overhead (Limits)" }
            ]}
          />
          <div className="flex justify-between text-[7px] text-slate-500 font-mono pt-0.5 uppercase tracking-tighter">
            <span>OS: {Math.round(totalCpuPercent)}%</span>
            <span>K8s Req: {formatCPU(totals.cpuReq)}</span>
            <span>Avail: {Math.max(0, 100 - totalCpuPercent - k8sCpuLimPercent).toFixed(0)}%</span>
          </div>
        </div>

        {/* Memory */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[10px] font-mono">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Database size={10} /> RAM Usage
            </span>
            <span className={classNames(totalMemPercent + k8sMemReqPercent > 90 ? "text-red-500 font-bold" : "text-slate-400")}>
              {usedMemGB.toFixed(1)}GB
            </span>
          </div>
          <MultiProgressBar
            height="h-2"
            colorMode={colorMode}
            segments={[
              { value: totalMemPercent, color: "bg-slate-500/40", title: "Current RAM Used by OS" },
              { value: k8sMemReqPercent, color: "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]", title: `Predicted K8s: ${formatMemory(totals.memReq)}` },
              { value: Math.max(0, k8sMemLimPercent - k8sMemReqPercent), color: "bg-red-500/30 border-l border-red-500/20", title: "Potential Overhead (Limits)" }
            ]}
          />
          <div className="flex justify-between text-[7px] text-slate-500 font-mono pt-0.5 uppercase tracking-tighter">
            <span>OS: {Math.round(totalMemPercent)}%</span>
            <span>K8s Req: {formatMemory(totals.memReq)}</span>
            <span>Free: {freeMemGB.toFixed(1)}GB</span>
          </div>
        </div>
      </div>

      <div className="mt-2 space-y-1">
        {totals.hasMissingLimits && (
          <div className="text-[8px] text-amber-500/80 flex items-center gap-1 bg-amber-500/5 p-1 rounded">
            <AlertCircle size={8} />
            Some nodes have no limits. Potential for "Noisy Neighbor" effect.
          </div>
        )}
        {(isOverCpu || isOverMem) && (
          <div className="text-[8px] text-red-500 font-bold leading-tight flex items-center gap-1 bg-red-500/10 p-1 rounded">
            <AlertCircle size={8} />
            CRITICAL: Potential usage exceeds host capacity!
          </div>
        )}
      </div>
    </div>
  );
};
