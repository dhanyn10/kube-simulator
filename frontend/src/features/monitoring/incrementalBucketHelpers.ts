import type { SimulationMetricPoint } from '@/store/types';

export interface BucketAccumulator {
  sums: Map<number, number>;
  counts: Map<number, number>;
  pruned: boolean;
}

export type AverageMetricKey = 'cpuPercent' | 'memoryValue' | 'replicas';
export type WorkloadBuckets = Record<AverageMetricKey, BucketAccumulator>;

export interface NetworkContribution {
  bucket: number;
  traffic: number;
  latency: number;
  sampleKey: string;
}

export interface NetworkBucketAccumulator {
  trafficSum: Map<number, number>;
  samples: Map<number, Set<string>>;
  latencyMax: Map<number, number>;
  pruned: boolean;
}

export interface WorkloadState {
  lastTick: number;
  lastRawMinute: number;
  cycle: number;
  maxBucket: number;
  buckets: WorkloadBuckets;
  lastPointSnapshot?: SimulationMetricPoint;
}

export const toMetricNumber = (value: unknown): number => Number(value) || 0;

export const createBucketAccumulator = (): BucketAccumulator => ({
  sums: new Map(),
  counts: new Map(),
  pruned: false,
});

export const createWorkloadBuckets = (): WorkloadBuckets => ({
  cpuPercent: createBucketAccumulator(),
  memoryValue: createBucketAccumulator(),
  replicas: createBucketAccumulator(),
});

export const createNetworkAccumulator = (): NetworkBucketAccumulator => ({
  trafficSum: new Map(),
  samples: new Map(),
  latencyMax: new Map(),
  pruned: false,
});

export const addBucketValue = (
  acc: BucketAccumulator,
  bucket: number,
  value: number
): void => {
  acc.sums.set(bucket, (acc.sums.get(bucket) || 0) + value);
  acc.counts.set(bucket, (acc.counts.get(bucket) || 0) + 1);
};

export const pruneBucketAccumulator = (
  acc: BucketAccumulator,
  maxBucket: number,
  capacity: number
): void => {
  if (maxBucket < 0) return;
  // Keep one extra bucket so slice(-capacity) still has the same boundary/gap layout.
  const minKeep = maxBucket - capacity;
  let removed = false;
  for (const key of acc.sums.keys()) {
    if (key < minKeep) {
      acc.sums.delete(key);
      acc.counts.delete(key);
      removed = true;
    }
  }
  if (removed) acc.pruned = true;
};

export const buildBucketAverageSeries = (
  acc: BucketAccumulator,
  capacity: number
): number[] => {
  if (acc.sums.size === 0) return [];
  const allBucketIndices = Array.from(acc.sums.keys()).sort((a, b) => a - b);
  const firstB = allBucketIndices[0];
  const maxB = allBucketIndices.at(-1)!;
  // Once old buckets are pruned, mirror the legacy contiguous window of exactly
  // `capacity` slots (including leading NaN gaps inside that window).
  const startB = acc.pruned ? Math.max(0, maxB - capacity + 1) : firstB;
  const fullData: number[] = [];
  for (let b = startB; b <= maxB; b++) {
    const sum = acc.sums.get(b);
    const count = acc.counts.get(b);
    fullData.push(count && count > 0 && sum !== undefined ? sum / count : Number.NaN);
  }
  return fullData.slice(-capacity).map((value) =>
    Number.isFinite(value) ? Math.round(value * 10) / 10 : value
  );
};

export const addNetworkContribution = (
  acc: NetworkBucketAccumulator,
  contribution: NetworkContribution
): void => {
  const { bucket, traffic, latency, sampleKey } = contribution;
  acc.trafficSum.set(bucket, (acc.trafficSum.get(bucket) || 0) + traffic);
  const samples = acc.samples.get(bucket) || new Set<string>();
  samples.add(sampleKey);
  acc.samples.set(bucket, samples);
  const existingLat = acc.latencyMax.get(bucket);
  if (existingLat === undefined || latency > existingLat) {
    acc.latencyMax.set(bucket, latency);
  }
};

export const pruneNetworkAccumulator = (
  acc: NetworkBucketAccumulator,
  maxBucket: number,
  capacity: number
): void => {
  if (maxBucket < 0) return;
  const minKeep = maxBucket - capacity;
  let removed = false;
  for (const key of acc.trafficSum.keys()) {
    if (key < minKeep) {
      acc.trafficSum.delete(key);
      removed = true;
    }
  }
  for (const key of acc.samples.keys()) {
    if (key < minKeep) acc.samples.delete(key);
  }
  for (const key of acc.latencyMax.keys()) {
    if (key < minKeep) acc.latencyMax.delete(key);
  }
  if (removed) acc.pruned = true;
};

export const lastFiniteValue = (values: number[]): number => {
  for (let i = values.length - 1; i >= 0; i--) {
    if (Number.isFinite(values[i])) return values[i];
  }
  return 0;
};

export const buildNetworkBucketArrays = (
  acc: NetworkBucketAccumulator,
  capacity: number
): { trafficArr: number[]; latArr: number[] } => {
  if (acc.trafficSum.size === 0) return { trafficArr: [], latArr: [] };
  const allIndices = Array.from(acc.trafficSum.keys()).sort((a, b) => a - b);
  const firstB = allIndices[0];
  const maxB = allIndices.at(-1)!;
  const startB = acc.pruned ? Math.max(0, maxB - capacity + 1) : firstB;
  const fullTraffic: number[] = [];
  const fullLat: number[] = [];
  for (let b = startB; b <= maxB; b++) {
    const sum = acc.trafficSum.get(b);
    const sampleCount = acc.samples.get(b)?.size ?? 0;
    const lat = acc.latencyMax.get(b);
    fullTraffic.push(sampleCount > 0 && sum !== undefined ? Math.round(sum / sampleCount) : Number.NaN);
    fullLat.push(lat ?? Number.NaN);
  }
  return {
    trafficArr: fullTraffic.slice(-capacity),
    latArr: fullLat.slice(-capacity),
  };
};

/** Returns the bucket index for a point using the same cycle-aware scheme as chart helpers. */
export const resolveMinuteBucket = (
  rawMinute: number | undefined,
  cycle: number,
  dayBuckets: number,
  intervalMinutes: number
): { bucket: number; rawMinute: number } => {
  const rawMin = rawMinute ?? 0;
  const minIdx = ((rawMin % 1440) + 1440) % 1440;
  return {
    rawMinute: rawMin,
    bucket: cycle * dayBuckets + Math.floor(minIdx / intervalMinutes),
  };
};

export const buildNetworkContribution = (
  point: SimulationMetricPoint,
  bucket: number
): NetworkContribution => ({
  bucket,
  traffic: point.trafficRpm ?? 0,
  latency: point.latencyMs ?? 0,
  sampleKey: String(point.tickIndex ?? point.minuteIndex ?? 0),
});
