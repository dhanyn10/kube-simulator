export interface SimulationMetricPoint {
  cpuPercent: number;
  memoryPercent: number;
  cpuValue: number;
  memoryValue: number;
  /** Effective CPU request, fallback to the limit when missing. Utilization is measured against it. */
  cpuRequest?: number;
  /** Effective memory request, fallback to the limit when missing. Utilization is measured against it. */
  memoryRequest?: number;
  cpuLimit: number;
  memoryLimit: number;
  isThrottled: boolean;
  isOOM: boolean;
  trafficRpm?: number;
  latencyMs?: number;
  replicas?: number;
  minuteIndex?: number;
  tickIndex?: number;
  timestamp?: number;
}
