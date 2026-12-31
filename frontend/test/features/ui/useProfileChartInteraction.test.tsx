import { describe, expect, it, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useProfileChartInteraction } from '@/features/ui/useProfileChartInteraction';
import type { ChartPoint } from '@/features/ui/kubechartTypes';

const points: ChartPoint[] = [
  { x: 0, y: 20, val: 10, hour: '00:00', minuteIdx: 0 },
  { x: 100, y: 0, val: 100, hour: '12:00', minuteIdx: 720 },
];

const options = {
  points,
  minuteIdx: 0,
  minVal: 0,
  maxVal: 100,
  chartHeight: 100,
  padTop: 0,
  padLeft: 0,
  chartWidth: 100,
};

describe('useProfileChartInteraction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cancels a scheduled hover frame when the pointer leaves before the frame flushes', () => {
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(42);
    const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});

    const { result } = renderHook(() => useProfileChartInteraction(options));
    const pointerEvent = {
      clientX: 50,
      clientY: 25,
      currentTarget: {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      },
    } as any;

    act(() => {
      result.current.handlePointerMove(pointerEvent);
    });
    expect(rafSpy).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.handlePointerLeave();
    });

    expect(cancelSpy).toHaveBeenCalledWith(42);
    expect(result.current.hoverData).toBeNull();
  });
});
