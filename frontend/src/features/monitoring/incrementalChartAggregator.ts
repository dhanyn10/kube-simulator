import type { SimulationMetricPoint } from '@/store/types';
import type { DeploymentSummary, TimeRangeFilter } from './types';
import { getIntervalCapacity, parseIntervalMinutes } from './chartAxisHelpers';
import type { SystemMonitorChartData } from './systemMonitorChartData';
import { buildSystemMonitorChartData } from './systemMonitorChartData';
import { buildIncrementalChartData } from './incrementalChartOutput';
import {
  addBucketValue,
  addNetworkContribution,
  buildNetworkContribution,
  createNetworkAccumulator,
  createWorkloadBuckets,
  pruneBucketAccumulator,
  pruneNetworkAccumulator,
  resolveMinuteBucket,
  toMetricNumber,
  type NetworkBucketAccumulator,
  type NetworkContribution,
  type WorkloadState,
} from './incrementalBucketHelpers';

interface WorkloadSyncResult {
  reset: boolean;
  contributions: NetworkContribution[];
}

const createWorkloadState = (): WorkloadState => ({
  lastTick: -1,
  lastRawMinute: -1,
  cycle: 0,
  maxBucket: -1,
  buckets: createWorkloadBuckets(),
});

const findFirstIndexAfterTick = (points: SimulationMetricPoint[], tick: number): number => {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const value = points[mid].tickIndex;
    if (typeof value === 'number' && value <= tick) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
};

const isSameMetricPoint = (
  left: SimulationMetricPoint | undefined,
  right: SimulationMetricPoint | undefined
): boolean => {
  if (!left || !right) return false;
  return (
    left.tickIndex === right.tickIndex &&
    left.minuteIndex === right.minuteIndex &&
    left.cpuPercent === right.cpuPercent &&
    left.memoryValue === right.memoryValue &&
    left.replicas === right.replicas &&
    left.trafficRpm === right.trafficRpm &&
    left.latencyMs === right.latencyMs &&
    left.isThrottled === right.isThrottled &&
    left.isOOM === right.isOOM
  );
};

/**
 * Streaming, incremental chart-data builder for the detached System Monitor.
 *
 * Keeps per-workload bucket accumulators and only folds newly arrived ticks into
 * them. On a new run, time-range switch, gap, or unindexed fixture it falls back
 * to a full rebuild so outputs remain identical to `buildSystemMonitorChartData`.
 */
export class IncrementalChartAggregator {
  private interval: TimeRangeFilter | null = null;
  private intervalMinutes = 60;
  private dayBuckets = 24;
  private capacity = 24;
  private readonly workloads = new Map<string, WorkloadState>();
  private network: NetworkBucketAccumulator = createNetworkAccumulator();
  private networkMaxBucket = -1;
  private networkDirty = true;
  private deploymentIds = new Set<string>();
  private processedPoints = 0;

  public getProcessedPointCount(): number {
    return this.processedPoints;
  }

  public getChartData(
    metrics: Record<string, SimulationMetricPoint[]>,
    deployments: DeploymentSummary[],
    interval: TimeRangeFilter
  ): SystemMonitorChartData {
    if (!this.canUseIncremental(metrics, deployments)) {
      this.resetAll();
      return buildSystemMonitorChartData(metrics, deployments, interval);
    }
    if (this.interval !== interval) {
      this.resetForInterval(interval);
    }
    this.syncDeploymentIds(deployments);

    let rebuildNetwork = this.networkDirty;
    const pendingNetwork: NetworkContribution[] = [];
    for (const dep of deployments) {
      const result = this.syncWorkload(dep.id, metrics[dep.id] || []);
      if (result.reset) {
        rebuildNetwork = true;
      } else if (result.contributions.length > 0) {
        pendingNetwork.push(...result.contributions);
      }
    }

    if (rebuildNetwork) {
      this.rebuildNetwork(metrics, deployments);
    } else if (pendingNetwork.length > 0) {
      this.applyNetworkContributions(pendingNetwork);
    }
    this.networkDirty = false;
    return this.buildChartData(metrics, deployments);
  }

  private resetAll(): void {
    this.interval = null;
    this.workloads.clear();
    this.network = createNetworkAccumulator();
    this.networkMaxBucket = -1;
    this.networkDirty = true;
    this.deploymentIds = new Set();
  }

  private resetForInterval(interval: TimeRangeFilter): void {
    this.interval = interval;
    this.intervalMinutes = parseIntervalMinutes(interval);
    this.dayBuckets = Math.max(1, Math.round(1440 / this.intervalMinutes));
    this.capacity = getIntervalCapacity(interval);
    this.workloads.clear();
    this.network = createNetworkAccumulator();
    this.networkMaxBucket = -1;
    this.networkDirty = true;
    this.deploymentIds = new Set();
  }

  private canUseIncremental(
    metrics: Record<string, SimulationMetricPoint[]>,
    deployments: DeploymentSummary[]
  ): boolean {
    for (const dep of deployments) {
      const points = metrics[dep.id];
      if (!points || points.length === 0) continue;
      const first = points[0];
      const last = points.at(-1);
      if (typeof first?.minuteIndex !== 'number' || typeof last?.minuteIndex !== 'number') {
        return false;
      }
      if (typeof first?.tickIndex !== 'number' || typeof last?.tickIndex !== 'number') {
        return false;
      }
    }
    return true;
  }

  private syncDeploymentIds(deployments: DeploymentSummary[]): void {
    const nextIds = new Set(deployments.map((dep) => dep.id));
    let changed = nextIds.size !== this.deploymentIds.size;
    if (!changed) {
      for (const id of nextIds) {
        if (!this.deploymentIds.has(id)) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    for (const id of Array.from(this.workloads.keys())) {
      if (!nextIds.has(id)) this.workloads.delete(id);
    }
    this.deploymentIds = nextIds;
    this.networkDirty = true;
  }

  private syncWorkload(
    workloadId: string,
    points: SimulationMetricPoint[]
  ): WorkloadSyncResult {
    if (points.length === 0) {
      const hadState = this.workloads.delete(workloadId);
      return { reset: hadState, contributions: [] };
    }
    const last = points.at(-1)!;
    const firstTick = points[0].tickIndex as number;
    const lastTick = last.tickIndex as number;
    let state = this.workloads.get(workloadId);
    let reset = false;
    let startIndex = points.length;

    if (!state) {
      reset = true;
    } else if (lastTick < state.lastTick || firstTick > state.lastTick) {
      reset = true;
    } else if (lastTick > state.lastTick) {
      startIndex = findFirstIndexAfterTick(points, state.lastTick);
      if (startIndex >= points.length) reset = true;
    } else if (lastTick === state.lastTick && !isSameMetricPoint(last, state.lastPointSnapshot)) {
      // The last point was replaced (for example its values changed without a
      // new tick); rebuild this workload so outputs match a full rebuild.
      reset = true;
    }

    if (reset) {
      state = createWorkloadState();
      this.workloads.set(workloadId, state);
      startIndex = 0;
    }

    const contributions: NetworkContribution[] = [];
    if (startIndex < points.length) {
      this.processWorkloadPoints(state, points, startIndex, contributions);
      state.lastTick = lastTick;
      this.pruneWorkloadState(state);
    }
    if (points.length > 0) {
      state.lastPointSnapshot = { ...points[points.length - 1] };
    }
    return { reset, contributions };
  }

  private processWorkloadPoints(
    state: WorkloadState,
    points: SimulationMetricPoint[],
    startIndex: number,
    contributions: NetworkContribution[]
  ): void {
    for (let i = startIndex; i < points.length; i++) {
      const point = points[i];
      const rawMin = point.minuteIndex ?? 0;
      if (state.lastRawMinute >= 0 && rawMin < state.lastRawMinute) {
        state.cycle += 1;
      }
      state.lastRawMinute = rawMin;
      const { bucket } = resolveMinuteBucket(
        rawMin,
        state.cycle,
        this.dayBuckets,
        this.intervalMinutes
      );
      addBucketValue(state.buckets.cpuPercent, bucket, toMetricNumber(point.cpuPercent));
      addBucketValue(state.buckets.memoryValue, bucket, toMetricNumber(point.memoryValue));
      addBucketValue(state.buckets.replicas, bucket, toMetricNumber(point.replicas));
      if (bucket > state.maxBucket) state.maxBucket = bucket;
      contributions.push(buildNetworkContribution(point, bucket));
      this.processedPoints += 1;
    }
  }

  private pruneWorkloadState(state: WorkloadState): void {
    pruneBucketAccumulator(state.buckets.cpuPercent, state.maxBucket, this.capacity);
    pruneBucketAccumulator(state.buckets.memoryValue, state.maxBucket, this.capacity);
    pruneBucketAccumulator(state.buckets.replicas, state.maxBucket, this.capacity);
  }

  private rebuildNetwork(
    metrics: Record<string, SimulationMetricPoint[]>,
    deployments: DeploymentSummary[]
  ): void {
    this.network = createNetworkAccumulator();
    this.networkMaxBucket = -1;
    for (const dep of deployments) {
      const points = metrics[dep.id] || [];
      let cycle = 0;
      let lastRawMinute = -1;
      for (const point of points) {
        const rawMin = point.minuteIndex ?? 0;
        if (lastRawMinute >= 0 && rawMin < lastRawMinute) cycle += 1;
        lastRawMinute = rawMin;
        const { bucket } = resolveMinuteBucket(
          rawMin,
          cycle,
          this.dayBuckets,
          this.intervalMinutes
        );
        addNetworkContribution(this.network, buildNetworkContribution(point, bucket));
        if (bucket > this.networkMaxBucket) this.networkMaxBucket = bucket;
      }
    }
    pruneNetworkAccumulator(this.network, this.networkMaxBucket, this.capacity);
  }

  private applyNetworkContributions(contributions: NetworkContribution[]): void {
    for (const contribution of contributions) {
      addNetworkContribution(this.network, contribution);
      if (contribution.bucket > this.networkMaxBucket) {
        this.networkMaxBucket = contribution.bucket;
      }
    }
    pruneNetworkAccumulator(this.network, this.networkMaxBucket, this.capacity);
  }

  private buildChartData(
    metrics: Record<string, SimulationMetricPoint[]>,
    deployments: DeploymentSummary[]
  ): SystemMonitorChartData {
    return buildIncrementalChartData(
      metrics,
      deployments,
      this.workloads,
      this.network,
      this.capacity
    );
  }
}

export const createIncrementalChartAggregator = (): IncrementalChartAggregator =>
  new IncrementalChartAggregator();
