import { useMemo } from 'react';
import type { ChartLayoutResult, ChartPadding, InternetProfileItem } from './kubechartTypes';
import { detectProfileInterval } from './kubechartCore';
import { computeChartLayout } from './kubechartLayout';

export interface ProfileChartModelOptions {
  readonly profile: InternetProfileItem;
  readonly width: number;
  readonly height: number;
  readonly padding?: ChartPadding;
  readonly intervalMinutes?: number;
}

export interface ProfileChartModel extends ChartLayoutResult {
  readonly intervalMinutes: number;
  readonly minValue: number;
  readonly maxValue: number;
}

const getValueRange = (values: number[]): { minValue: number; maxValue: number } => {
  if (values.length === 0) {
    return { minValue: 0, maxValue: 0 };
  }
  let minValue = values[0];
  let maxValue = values[0];
  for (const value of values) {
    if (value < minValue) minValue = value;
    if (value > maxValue) maxValue = value;
  }
  return { minValue, maxValue };
};

/**
 * Shared memoized chart model used by the read-only traffic chart, the
 * mini gallery preview, and the interactive profile editor.
 */
export function useProfileChartModel({
  profile,
  width,
  height,
  padding,
  intervalMinutes
}: ProfileChartModelOptions): ProfileChartModel {
  const detectedInterval = useMemo(
    () => detectProfileInterval(profile.hourly || profile.daily || {}),
    [profile.hourly, profile.daily]
  );
  const resolvedInterval = intervalMinutes ?? detectedInterval;
  const padLeft = padding?.padLeft ?? 0;
  const padRight = padding?.padRight ?? 0;
  const padTop = padding?.padTop ?? 0;
  const padBottom = padding?.padBottom ?? 0;

  const layout = useMemo(
    () =>
      computeChartLayout(profile, {
        width,
        height,
        padding: { padLeft, padRight, padTop, padBottom },
        intervalMinutes: resolvedInterval
      }),
    [profile.hourly, profile.daily, width, height, padLeft, padRight, padTop, padBottom, resolvedInterval]
  );

  const { minValue, maxValue } = useMemo(() => getValueRange(layout.values), [layout.values]);

  return useMemo(
    () => ({
      ...layout,
      intervalMinutes: resolvedInterval,
      minValue,
      maxValue
    }),
    [layout, resolvedInterval, minValue, maxValue]
  );
}
