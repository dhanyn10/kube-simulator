import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTrafficChartKeyboard } from '@/features/ui/useTrafficChartKeyboard';
import type { ChartPoint } from '@/features/ui/kubechartTypes';

const points: ChartPoint[] = [
  { x: 0, y: 10, val: 50, hour: '00:00', minuteIdx: 0 },
  { x: 100, y: 5, val: 95, hour: '01:00', minuteIdx: 60 },
  { x: 200, y: 20, val: 5, hour: '02:00', minuteIdx: 120 },
];

const keyEvent = (key: string) =>
  ({ key, preventDefault: vi.fn() }) as any;

describe('useTrafficChartKeyboard', () => {
  it('ignores empty charts and unsupported keys', () => {
    const onUpdatePoint = vi.fn();
    const onHoverChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ chartPoints }: { chartPoints: ChartPoint[] }) =>
        useTrafficChartKeyboard({
          points: chartPoints,
          minuteIdx: 30,
          minVal: 0,
          maxVal: 100,
          onUpdatePoint,
          onHoverChange,
        }),
      { initialProps: { chartPoints: [] as ChartPoint[] } }
    );

    const emptyEvent = keyEvent('ArrowRight');
    result.current(emptyEvent);
    expect(emptyEvent.preventDefault).not.toHaveBeenCalled();
    expect(onHoverChange).not.toHaveBeenCalled();

    rerender({ chartPoints: points });
    const unsupported = keyEvent('Enter');
    result.current(unsupported);
    expect(unsupported.preventDefault).not.toHaveBeenCalled();
    expect(onUpdatePoint).not.toHaveBeenCalled();
  });

  it('navigates, edits, escapes, and recovers from a stale selected index', () => {
    const onUpdatePoint = vi.fn();
    const onHoverChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ chartPoints }: { chartPoints: ChartPoint[] }) =>
        useTrafficChartKeyboard({
          points: chartPoints,
          minuteIdx: 30,
          minVal: 0,
          maxVal: 100,
          onUpdatePoint,
          onHoverChange,
        }),
      { initialProps: { chartPoints: points } }
    );

    const firstRight = keyEvent('ArrowRight');
    result.current(firstRight);
    expect(firstRight.preventDefault).toHaveBeenCalled();
    expect(onHoverChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hourStr: '01:00', val: 95, minuteIndex: 60 })
    );

    result.current(keyEvent('ArrowRight'));
    result.current(keyEvent('ArrowDown'));
    expect(onUpdatePoint).toHaveBeenLastCalledWith('02:00', 10);
    expect(onHoverChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hourStr: '02:00', val: 10 })
    );

    result.current(keyEvent('ArrowRight'));
    result.current(keyEvent('ArrowLeft'));
    result.current(keyEvent('ArrowUp'));
    expect(onUpdatePoint).toHaveBeenLastCalledWith('01:00', 100);

    const escape = keyEvent('Escape');
    result.current(escape);
    expect(escape.preventDefault).toHaveBeenCalled();
    expect(onHoverChange).toHaveBeenLastCalledWith(null);

    result.current(keyEvent('ArrowLeft'));
    expect(onHoverChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hourStr: '00:00', val: 50 })
    );

    result.current(keyEvent('ArrowRight'));
    rerender({ chartPoints: [points[0]] });
    result.current(keyEvent('ArrowRight'));
    expect(onHoverChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hourStr: '00:00', val: 50 })
    );
  });

  it('moves the hover selection without updating when editing is locked', () => {
    const onUpdatePoint = vi.fn();
    const onHoverChange = vi.fn();
    const { result } = renderHook(() =>
      useTrafficChartKeyboard({
        points,
        minuteIdx: 0,
        minVal: 0,
        maxVal: 100,
        editingLocked: true,
        onUpdatePoint,
        onHoverChange,
      })
    );

    result.current(keyEvent('ArrowUp'));
    expect(onUpdatePoint).not.toHaveBeenCalled();
    expect(onHoverChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hourStr: '00:00', val: 50 })
    );
  });
});
