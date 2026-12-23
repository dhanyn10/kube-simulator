import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useProfileChartModel } from '@/features/ui/useProfileChartModel';
import type { InternetProfileItem } from '@/features/ui';

const subHourlyProfile: InternetProfileItem = {
  name: 'Sub Hourly',
  hourly: {
    '00:00': 100,
    '00:10': 300,
    '01:00': 200,
  }
};

const padding = { padLeft: 10, padRight: 10, padTop: 10, padBottom: 10 };

describe('useProfileChartModel', () => {
  it('detects interval, computes stats, and keeps the model referentially stable', () => {
    const { result, rerender } = renderHook(
      ({ profile }) =>
        useProfileChartModel({
          profile,
          width: 200,
          height: 100,
          padding
        }),
      { initialProps: { profile: subHourlyProfile } }
    );

    expect(result.current.intervalMinutes).toBe(10);
    expect(result.current.points).toHaveLength(145);
    expect(result.current.minValue).toBe(100);
    expect(result.current.maxValue).toBe(300);
    expect(result.current.yTicks).toHaveLength(5);

    const firstModel = result.current;
    rerender({ profile: subHourlyProfile });
    expect(result.current).toBe(firstModel);
  });

  it('supports explicit interval override and daily fallback profiles', () => {
    const dailyProfile = {
      name: 'Daily',
      daily: { '00:00': 500, '01:00': 1000 }
    } as unknown as InternetProfileItem;

    const { result } = renderHook(() =>
      useProfileChartModel({
        profile: dailyProfile,
        width: 200,
        height: 100,
        padding,
        intervalMinutes: 30
      })
    );

    expect(result.current.intervalMinutes).toBe(30);
    expect(result.current.points).toHaveLength(49);
    expect(result.current.minValue).toBe(500);
    expect(result.current.maxValue).toBe(1000);
  });
});
