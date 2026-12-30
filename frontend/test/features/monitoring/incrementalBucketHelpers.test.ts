import { describe, it, expect } from 'vitest';
import type { SimulationMetricPoint } from '@/store/types';
import {
  buildBucketAverageSeries,
  buildNetworkContribution,
  createBucketAccumulator,
  lastFiniteValue,
  pruneBucketAccumulator,
  resolveMinuteBucket,
} from '@/features/monitoring/incrementalBucketHelpers';

describe('incrementalBucketHelpers edge branches', () => {
  it('does not prune bucket accumulators when maxBucket is negative', () => {
    const accumulator = createBucketAccumulator();
    accumulator.sums.set(1, 10);
    accumulator.counts.set(1, 1);

    pruneBucketAccumulator(accumulator, -1, 2);

    expect(accumulator.sums.get(1)).toBe(10);
    expect(accumulator.pruned).toBe(false);
  });

  it('returns an empty average series when the accumulator has no buckets', () => {
    expect(buildBucketAverageSeries(createBucketAccumulator(), 5)).toEqual([]);
  });

  it('skips non-finite trailing values and falls back to zero when none are finite', () => {
    expect(lastFiniteValue([1, Number.NaN, 2, Number.POSITIVE_INFINITY, Number.NaN])).toBe(2);
    expect(lastFiniteValue([Number.NaN, Number.POSITIVE_INFINITY])).toBe(0);
  });

  it('defaults missing raw minute and network contribution fields', () => {
    expect(resolveMinuteBucket(undefined, 1, 24, 5)).toEqual({ rawMinute: 0, bucket: 24 });
    expect(buildNetworkContribution({} as SimulationMetricPoint, 2)).toEqual({
      bucket: 2,
      traffic: 0,
      latency: 0,
      sampleKey: '0',
    });
    expect(
      buildNetworkContribution({ minuteIndex: 42 } as SimulationMetricPoint, 3).sampleKey
    ).toBe('42');
  });
});
