import type { SimulationMetricPoint } from '@/types';

/** In-memory metric retention: two full 24h cycles (2 x 1440 simulated minutes). */
export const METRIC_SERIES_CAPACITY = 2880;

/**
 * Fixed-capacity, typed-array metric series with O(1) append and no per-tick
 * array copying. Exposed to legacy array consumers through an Array-like proxy.
 */
export class MetricSeriesRing {
  private readonly capacity: number;
  private head = 0;
  private count = 0;

  private readonly cpuPercent: Float64Array;
  private readonly memoryPercent: Float64Array;
  private readonly cpuValue: Float64Array;
  private readonly memoryValue: Float64Array;
  private readonly cpuRequest: Float64Array;
  private readonly memoryRequest: Float64Array;
  private readonly cpuLimit: Float64Array;
  private readonly memoryLimit: Float64Array;
  private readonly trafficRpm: Float64Array;
  private readonly latencyMs: Float64Array;
  private readonly timestamp: Float64Array;
  private readonly minuteIndex: Int32Array;
  private readonly tickIndex: Int32Array;
  private readonly replicas: Int32Array;
  private readonly flags: Uint8Array;

  constructor(capacity: number = METRIC_SERIES_CAPACITY) {
    this.capacity = Math.max(1, Math.floor(capacity));
    const cap = this.capacity;
    this.cpuPercent = new Float64Array(cap);
    this.memoryPercent = new Float64Array(cap);
    this.cpuValue = new Float64Array(cap);
    this.memoryValue = new Float64Array(cap);
    this.cpuRequest = new Float64Array(cap);
    this.memoryRequest = new Float64Array(cap);
    this.cpuLimit = new Float64Array(cap);
    this.memoryLimit = new Float64Array(cap);
    this.trafficRpm = new Float64Array(cap);
    this.latencyMs = new Float64Array(cap);
    this.timestamp = new Float64Array(cap);
    this.minuteIndex = new Int32Array(cap);
    this.tickIndex = new Int32Array(cap);
    this.replicas = new Int32Array(cap);
    this.flags = new Uint8Array(cap);
  }

  public get length(): number {
    return this.count;
  }

  public get maxCapacity(): number {
    return this.capacity;
  }

  /** Returns the physical slot for a chronological index. */
  private physicalIndex(logicalIndex: number): number {
    const start = this.count < this.capacity ? 0 : this.head;
    return (start + logicalIndex) % this.capacity;
  }

  private optionalNumber(value: number | undefined): number {
    return typeof value === 'number' ? value : Number.NaN;
  }

  private writeAt(index: number, point: SimulationMetricPoint): void {
    this.cpuPercent[index] = point.cpuPercent;
    this.memoryPercent[index] = point.memoryPercent;
    this.cpuValue[index] = point.cpuValue;
    this.memoryValue[index] = point.memoryValue;
    this.cpuRequest[index] = this.optionalNumber(point.cpuRequest);
    this.memoryRequest[index] = this.optionalNumber(point.memoryRequest);
    this.cpuLimit[index] = point.cpuLimit;
    this.memoryLimit[index] = point.memoryLimit;
    this.trafficRpm[index] = this.optionalNumber(point.trafficRpm);
    this.latencyMs[index] = this.optionalNumber(point.latencyMs);
    this.timestamp[index] = this.optionalNumber(point.timestamp);
    this.minuteIndex[index] = typeof point.minuteIndex === 'number' ? point.minuteIndex : -1;
    this.tickIndex[index] = typeof point.tickIndex === 'number' ? point.tickIndex : -1;
    this.replicas[index] = typeof point.replicas === 'number' ? point.replicas : -1;
    this.flags[index] = (point.isThrottled ? 1 : 0) | (point.isOOM ? 2 : 0);
  }

  private optional(value: number): number | undefined {
    return Number.isNaN(value) ? undefined : value;
  }

  /** Builds a point object only when a consumer actually reads it. */
  public getPoint(logicalIndex: number): SimulationMetricPoint | undefined {
    if (!Number.isInteger(logicalIndex) || logicalIndex < 0 || logicalIndex >= this.count) {
      return undefined;
    }
    const index = this.physicalIndex(logicalIndex);
    const minuteIndex = this.minuteIndex[index];
    const tickIndex = this.tickIndex[index];
    const replicas = this.replicas[index];
    const flagBits = this.flags[index];
    return {
      cpuPercent: this.cpuPercent[index],
      memoryPercent: this.memoryPercent[index],
      cpuValue: this.cpuValue[index],
      memoryValue: this.memoryValue[index],
      cpuRequest: this.optional(this.cpuRequest[index]),
      memoryRequest: this.optional(this.memoryRequest[index]),
      cpuLimit: this.cpuLimit[index],
      memoryLimit: this.memoryLimit[index],
      isThrottled: (flagBits & 1) !== 0,
      isOOM: (flagBits & 2) !== 0,
      trafficRpm: this.optional(this.trafficRpm[index]),
      latencyMs: this.optional(this.latencyMs[index]),
      replicas: replicas >= 0 ? replicas : undefined,
      minuteIndex: minuteIndex >= 0 ? minuteIndex : undefined,
      tickIndex: tickIndex >= 0 ? tickIndex : undefined,
      timestamp: this.optional(this.timestamp[index]),
    };
  }

  /** Appends a point, replacing the newest slot when the minute repeats. */
  public appendOrReplace(point: SimulationMetricPoint): void {
    if (this.count > 0) {
      const lastIndex = this.physicalIndex(this.count - 1);
      const lastMinute = this.minuteIndex[lastIndex];
      if (
        lastMinute >= 0 &&
        typeof point.minuteIndex === 'number' &&
        lastMinute === point.minuteIndex
      ) {
        this.writeAt(lastIndex, point);
        return;
      }
    }
    this.writeAt(this.head, point);
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  /** Seeds from an existing plain array, keeping only the newest capacity items. */
  public seed(points: readonly SimulationMetricPoint[]): void {
    if (points.length === 0) return;
    const start = Math.max(0, points.length - this.capacity);
    for (let i = start; i < points.length; i++) {
      this.appendOrReplace(points[i]);
    }
  }

  /** Returns the newest `limit` points as plain objects for IPC payloads. */
  public sampleLast(limit: number): SimulationMetricPoint[] {
    const safeLimit = Math.max(0, Math.floor(limit));
    const take = Math.min(this.count, safeLimit);
    const start = this.count - take;
    const out: SimulationMetricPoint[] = new Array(take);
    for (let i = 0; i < take; i++) {
      out[i] = this.getPoint(start + i)!;
    }
    return out;
  }

  public toArray(): SimulationMetricPoint[] {
    return this.sampleLast(this.count);
  }
}

const ringByProxy = new WeakMap<object, MetricSeriesRing>();

const parseArrayIndex = (prop: string | symbol): number | null => {
  if (typeof prop !== 'string' || prop === '') return null;
  const index = Number(prop);
  if (!Number.isInteger(index) || index < 0 || String(index) !== prop) return null;
  return index;
};

/** Attaches an Array-like proxy to a ring; Array.isArray(proxy) stays true. */
export const createMetricSeriesRing = (
  capacity: number = METRIC_SERIES_CAPACITY
): SimulationMetricPoint[] => {
  const ring = new MetricSeriesRing(capacity);
  const proxy = new Proxy([] as SimulationMetricPoint[], {
    get(target, prop, receiver) {
      if (prop === 'length') return ring.length;
      const index = parseArrayIndex(prop);
      if (index !== null) return ring.getPoint(index);
      if (prop === 'toJSON') return () => ring.toArray();
      return Reflect.get(target, prop, receiver);
    },
    has(target, prop) {
      const index = parseArrayIndex(prop);
      if (index !== null) return index < ring.length;
      return Reflect.has(target, prop);
    },
  });
  ringByProxy.set(proxy, ring);
  return proxy;
};

/** Resolves the raw ring behind a proxy, or null for plain arrays. */
export const getMetricSeriesRing = (value: unknown): MetricSeriesRing | null => {
  if (!value || typeof value !== 'object') return null;
  return ringByProxy.get(value as object) ?? null;
};
