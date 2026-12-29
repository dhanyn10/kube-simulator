import type React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTrafficChartHover } from '@/features/ui/useTrafficChartHover';

const pointerEvent = () =>
  ({
    clientX: 20,
    clientY: 20,
    currentTarget: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    },
  }) as unknown as React.PointerEvent<SVGRectElement>;

describe('useTrafficChartHover', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('skips updating hover data when a drag starts before the scheduled frame runs', () => {
    let frameCallback: (() => void) | null = null;
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      frameCallback = callback as () => void;
      return 1;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});

    const draggingHourRef = { current: null as string | null };
    const { result } = renderHook(() =>
      useTrafficChartHover({
        points: [{ hour: '00:00', value: 100 }],
        padLeft: 0,
        chartWidth: 100,
        draggingHourRef,
        isDragging: false,
      })
    );

    act(() => {
      result.current.handleGraphPointerMove(pointerEvent());
    });
    expect(frameCallback).not.toBeNull();

    draggingHourRef.current = '00:00';
    act(() => {
      frameCallback?.();
    });

    expect(result.current.hoverData).toBeNull();
  });

  it('cancels a pending hover frame when the pointer leaves the chart', () => {
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 7);
    const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});

    const draggingHourRef = { current: null as string | null };
    const { result } = renderHook(() =>
      useTrafficChartHover({
        points: [{ hour: '00:00', value: 100 }],
        padLeft: 0,
        chartWidth: 100,
        draggingHourRef,
        isDragging: false,
      })
    );

    act(() => {
      result.current.handleGraphPointerMove(pointerEvent());
    });
    act(() => {
      result.current.handleGraphPointerLeave();
    });

    expect(cancelSpy).toHaveBeenCalledWith(7);
    expect(result.current.hoverData).toBeNull();
  });
});
