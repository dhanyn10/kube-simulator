interface MockMetricHistoryState {
  readonly metricHistory: Array<Record<string, any>>;
}

interface MockMetricQuery {
  runId: string;
  latest: boolean;
  workloadId: string;
  fromTick?: number;
  toTick?: number;
  limit: number;
  offset: number;
  bucketSize: number;
}

const METRIC_QUERY_HARD_CAP = 50000;

const METRIC_AVG_FIELDS = [
  'cpuPercent',
  'memoryPercent',
  'cpuValue',
  'memoryValue',
  'trafficRpm',
  'latencyMs',
  'replicas',
] as const;

type MetricAvgField = (typeof METRIC_AVG_FIELDS)[number];

interface MetricStats {
  sum: number;
  min: number;
  max: number;
}

interface MockBucketAccumulator {
  runId: string;
  workloadId: string;
  bucketIndex: number;
  sampleCount: number;
  firstTick: number;
  lastTick: number;
  isThrottled: boolean;
  isOOM: boolean;
  stats: Record<MetricAvgField, MetricStats>;
}

const normalizeQuery = (raw: any): MockMetricQuery => {
  const name = (value: unknown): string => (typeof value === 'string' ? value : '');
  const tick = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  const rawLimit = typeof raw?.limit === 'number' ? raw.limit : 0;
  const rawOffset = typeof raw?.offset === 'number' ? raw.offset : 0;
  const rawBucket = typeof raw?.bucketSize === 'number' ? raw.bucketSize : 0;
  return {
    runId: name(raw?.runId),
    latest: raw?.latest === true,
    workloadId: name(raw?.workloadId),
    fromTick: tick(raw?.fromTick),
    toTick: tick(raw?.toTick),
    limit: rawLimit > 0 && rawLimit <= METRIC_QUERY_HARD_CAP ? rawLimit : METRIC_QUERY_HARD_CAP,
    offset: Math.max(0, rawOffset),
    bucketSize: rawBucket,
  };
};

const matchesQuery = (point: Record<string, any>, query: MockMetricQuery): boolean => {
  if (point.runId !== query.runId) return false;
  if (query.workloadId && point.workloadId !== query.workloadId) return false;
  const tick = Number(point.tickIndex) || 0;
  if (query.fromTick !== undefined && tick < query.fromTick) return false;
  if (query.toTick !== undefined && tick > query.toTick) return false;
  return true;
};

const compareRawPoints = (a: Record<string, any>, b: Record<string, any>): number => {
  const tsDiff = (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
  if (tsDiff !== 0) return tsDiff;
  const tickDiff = (Number(a.tickIndex) || 0) - (Number(b.tickIndex) || 0);
  if (tickDiff !== 0) return tickDiff;
  return String(a.workloadId ?? '').localeCompare(String(b.workloadId ?? ''));
};

const emptyResult = (query: MockMetricQuery) => ({
  runId: query.runId,
  mode: query.bucketSize > 0 ? 'aggregated' : 'raw',
  points: [],
  buckets: [],
  total: 0,
  limit: query.limit,
  offset: query.offset,
  hasMore: false,
});

const queryRaw = (state: MockMetricHistoryState, query: MockMetricQuery) => {
  if (!query.runId) return emptyResult(query);
  const filtered = state.metricHistory
    .filter((point) => matchesQuery(point, query))
    .sort(compareRawPoints);
  const page = filtered.slice(query.offset, query.offset + query.limit);
  return {
    runId: query.runId,
    mode: 'raw',
    points: page,
    buckets: [],
    total: filtered.length,
    limit: query.limit,
    offset: query.offset,
    hasMore: query.offset + page.length < filtered.length,
  };
};

const createBucket = (point: Record<string, any>, bucketIndex: number): MockBucketAccumulator => {
  const stats = {} as Record<MetricAvgField, MetricStats>;
  for (const field of METRIC_AVG_FIELDS) {
    const value = Number(point[field]) || 0;
    stats[field] = { sum: value, min: value, max: value };
  }
  const tick = Number(point.tickIndex) || 0;
  return {
    runId: String(point.runId),
    workloadId: String(point.workloadId),
    bucketIndex,
    sampleCount: 1,
    firstTick: tick,
    lastTick: tick,
    isThrottled: Boolean(point.isThrottled),
    isOOM: Boolean(point.isOOM),
    stats,
  };
};

const addPointToBucket = (bucket: MockBucketAccumulator, point: Record<string, any>): void => {
  const tick = Number(point.tickIndex) || 0;
  bucket.sampleCount += 1;
  bucket.firstTick = Math.min(bucket.firstTick, tick);
  bucket.lastTick = Math.max(bucket.lastTick, tick);
  bucket.isThrottled = bucket.isThrottled || Boolean(point.isThrottled);
  bucket.isOOM = bucket.isOOM || Boolean(point.isOOM);
  for (const field of METRIC_AVG_FIELDS) {
    const value = Number(point[field]) || 0;
    const stats = bucket.stats[field];
    stats.sum += value;
    if (value < stats.min) stats.min = value;
    if (value > stats.max) stats.max = value;
  }
};

const serializeBucket = (bucket: MockBucketAccumulator, bucketSize: number) => {
  const output: Record<string, any> = {
    runId: bucket.runId,
    workloadId: bucket.workloadId,
    bucketIndex: bucket.bucketIndex,
    bucketStartTick: bucket.bucketIndex * bucketSize,
    bucketEndTick: bucket.bucketIndex * bucketSize + bucketSize - 1,
    firstTick: bucket.firstTick,
    lastTick: bucket.lastTick,
    sampleCount: bucket.sampleCount,
    isThrottled: bucket.isThrottled,
    isOOM: bucket.isOOM,
  };
  for (const field of METRIC_AVG_FIELDS) {
    const stats = bucket.stats[field];
    output[`${field}Avg`] = stats.sum / bucket.sampleCount;
    output[`${field}Min`] = stats.min;
    output[`${field}Max`] = stats.max;
  }
  return output;
};

const queryAggregated = (state: MockMetricHistoryState, query: MockMetricQuery) => {
  if (!query.runId) return emptyResult(query);
  const buckets = new Map<string, MockBucketAccumulator>();
  for (const point of state.metricHistory) {
    if (!matchesQuery(point, query)) continue;
    const bucketIndex = Math.floor((Number(point.tickIndex) || 0) / query.bucketSize);
    const key = `${String(point.workloadId)}\u0000${bucketIndex}`;
    const existing = buckets.get(key);
    if (existing) {
      addPointToBucket(existing, point);
    } else {
      buckets.set(key, createBucket(point, bucketIndex));
    }
  }
  const sorted = Array.from(buckets.values()).sort((a, b) => {
    const workloadDiff = a.workloadId.localeCompare(b.workloadId);
    return workloadDiff !== 0 ? workloadDiff : a.bucketIndex - b.bucketIndex;
  });
  const page = sorted.slice(query.offset, query.offset + query.limit);
  return {
    runId: query.runId,
    mode: 'aggregated',
    points: [],
    buckets: page.map((bucket) => serializeBucket(bucket, query.bucketSize)),
    total: sorted.length,
    limit: query.limit,
    offset: query.offset,
    hasMore: query.offset + page.length < sorted.length,
  };
};

const resolveLatestRunId = (state: MockMetricHistoryState): string => {
  let latestId = '';
  let latestTimestamp = -Infinity;
  for (const point of state.metricHistory) {
    const timestamp = Number(point.timestamp);
    const safeTimestamp = Number.isFinite(timestamp) ? timestamp : 0;
    const runId = typeof point.runId === 'string' ? point.runId : '';
    if (runId && safeTimestamp >= latestTimestamp) {
      latestTimestamp = safeTimestamp;
      latestId = runId;
    }
  }
  return latestId;
};

export const queryMockMetricHistory = (
  state: MockMetricHistoryState,
  queryJson: string
): string => {
  let parsed: any;
  try {
    parsed = JSON.parse(queryJson);
  } catch {
    return '{"error":"invalid metric history query"}';
  }
  const query = normalizeQuery(parsed);
  if (query.bucketSize < 0) {
    return '{"error":"bucketSize must be non-negative"}';
  }
  if (!query.runId && query.latest) {
    query.runId = resolveLatestRunId(state);
  }
  if (query.fromTick !== undefined && query.toTick !== undefined && query.fromTick > query.toTick) {
    return JSON.stringify(emptyResult(query));
  }
  const result = query.bucketSize > 0
    ? queryAggregated(state, query)
    : queryRaw(state, query);
  return JSON.stringify(result);
};
