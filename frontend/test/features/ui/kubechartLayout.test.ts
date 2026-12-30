import { describe, it, expect, vi } from 'vitest';
import { computeChartLayout, computeYAxisTicks } from '@/features/ui';

describe('kubechartLayout edge branches', () => {
  it('handles malformed time labels and non-finite values or dimensions', () => {
    const malformed = computeChartLayout([{ time: 'abc', value: 1 } as any], {
      width: 200,
      height: 100,
    });
    expect(malformed.points).toHaveLength(1);

    const invalidTime = computeChartLayout([{ time: '12:ab', value: 1 } as any], {
      width: 200,
      height: 100,
    });
    expect(invalidTime.points).toHaveLength(1);

    const nanPoint = computeChartLayout([{ time: 0, value: Number.NaN } as any], {
      width: 200,
      height: 100,
    });
    expect(nanPoint.values).toEqual([0]);
    expect(nanPoint.points[0].val).toBe(0);

    const fallbackDims = computeChartLayout([], {
      width: Number.NaN,
      height: Number.POSITIVE_INFINITY,
      minVal: Number.NaN,
    });
    expect(fallbackDims.chartWidth).toBe(0);
    expect(fallbackDims.chartHeight).toBe(0);
  });

  it('clamps non-finite y-axis inputs', () => {
    const ticks = computeYAxisTicks(Number.NaN, Number.NaN, Number.NaN, Number.NaN);
    expect(ticks).toHaveLength(5);
    expect(ticks[0]).toMatchObject({ val: 0, y: 0 });
  });

  it('rejects time labels when codePointAt returns undefined', () => {
    const spy = vi.spyOn(String.prototype, 'codePointAt').mockReturnValue(undefined);
    try {
      const layout = computeChartLayout([{ time: '12:00', value: 1 } as any], {
        width: 200,
        height: 100,
      });
      expect(layout.points).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });
});
