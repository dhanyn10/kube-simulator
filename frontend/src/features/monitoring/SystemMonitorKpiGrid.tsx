import { Cpu, Database, Server, Activity, AlertCircle } from 'lucide-react';
import { SystemMonitorStatCard } from './StatCard';
import type { SystemMonitorColorMode, SystemMonitorClusterTotals } from './systemMonitorTypes';
import type { MonitoredThreshold } from './dashboardHelpers';

export interface SystemMonitorKpiGridProps {
  readonly clusterTotals: SystemMonitorClusterTotals;
  readonly colorMode: SystemMonitorColorMode;
  readonly cpuSparkline: number[];
  readonly memSparkline: number[];
  readonly cpuThreshold: MonitoredThreshold;
  readonly memThreshold: MonitoredThreshold;
  readonly podThreshold: MonitoredThreshold;
  readonly errorThreshold: MonitoredThreshold;
}

export const SystemMonitorKpiGrid = ({
  clusterTotals,
  colorMode,
  cpuSparkline,
  memSparkline,
  cpuThreshold,
  memThreshold,
  podThreshold,
  errorThreshold,
}: SystemMonitorKpiGridProps) => (
  <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
    <SystemMonitorStatCard
      title="Cluster CPU"
      value={clusterTotals.cpuPercent}
      unit="%"
      subtitle={`${clusterTotals.cpuUsed}m / ${clusterTotals.cpuLimit || 1000}m`}
      icon={<Cpu size={15} />}
      sparklineData={cpuSparkline}
      threshold={cpuThreshold}
      colorMode={colorMode}
    />

    <SystemMonitorStatCard
      title="Cluster Memory"
      value={clusterTotals.memoryPercent}
      unit="%"
      subtitle={`${clusterTotals.memoryMb} MiB / ${clusterTotals.memoryLimitMb || 1024} MiB`}
      icon={<Database size={15} />}
      sparklineData={memSparkline}
      threshold={memThreshold}
      colorMode={colorMode}
    />

    <SystemMonitorStatCard
      title="Workload Pods"
      value={`${clusterTotals.readyPods} / ${clusterTotals.totalPods}`}
      unit="pods"
      subtitle="Ready / Desired"
      icon={<Server size={15} />}
      threshold={podThreshold}
      colorMode={colorMode}
    />

    <SystemMonitorStatCard
      title="Throughput"
      value={clusterTotals.totalTrafficRpm.toLocaleString()}
      unit="req/min"
      subtitle="Ingress Traffic"
      icon={<Activity size={15} />}
      threshold="normal"
      colorMode={colorMode}
    />

    <SystemMonitorStatCard
      title="Error Rate"
      value={`${clusterTotals.errorRate}.00`}
      unit="%"
      subtitle="5xx / Throttled"
      icon={<AlertCircle size={15} />}
      threshold={errorThreshold}
      colorMode={colorMode}
    />
  </div>
);
