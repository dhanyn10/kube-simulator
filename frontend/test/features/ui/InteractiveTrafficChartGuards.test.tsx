import React from 'react';
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { InteractiveTrafficChart } from '@/features/ui/InteractiveTrafficChart';
import { useFlowStore } from '@/store';
import type { InternetProfileItem } from '@/features/ui';

vi.mock('@/features/ui/InteractiveTrafficChartHeader', () => ({
  InteractiveTrafficChartHeader: ({ onUpdateName }: { onUpdateName: (name: string) => void }) => (
    <button type="button" data-testid="mock-name-btn" onClick={() => onUpdateName('changed-name')}>
      Name
    </button>
  ),
}));

vi.mock('@/features/ui/InteractiveTrafficChartPoints', () => ({
  InteractiveTrafficChartPoints: ({
    onPointerDown,
  }: {
    onPointerDown: (hour: string, event: React.PointerEvent) => void;
  }) => (
    <circle
      data-testid="mock-point-btn"
      onPointerDown={(event) => onPointerDown('00:00', event)}
    />
  ),
}));

vi.mock('@/features/ui/InteractiveTrafficChartSvg', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/ui/InteractiveTrafficChartSvg')>();
  const ActualSvg = actual.InteractiveTrafficChartSvg;
  return {
    InteractiveTrafficChartSvg: (props: React.ComponentProps<typeof ActualSvg>) => (
      <>
        <ActualSvg {...props} />
        <button
          type="button"
          data-testid="mock-pointer-up-no-event"
          onClick={() => (props.onPointerUp as () => void)()}
        >
          Up
        </button>
      </>
    ),
  };
});

vi.mock('@/features/ui/ProfileChartControls', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/ui/ProfileChartControls')>();
  return {
    ...actual,
    ResampleWarningOverlay: ({ onConfirm }: { onConfirm: () => void }) => (
      <button type="button" data-testid="mock-confirm-resample" onClick={onConfirm}>
        Confirm
      </button>
    ),
  };
});

const profile: InternetProfileItem = {
  id: 'p1',
  name: 'Test Profile',
  category: 'E-Commerce',
  description: 'Test',
  hourly: {
    '00:00': 100,
    '01:00': 200,
  },
};

describe('InteractiveTrafficChart editing guards', () => {
  let rafCallbacks: FrameRequestCallback[];

  beforeEach(() => {
    vi.clearAllMocks();
    rafCallbacks = [];
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      rafCallbacks.push(callback);
      return rafCallbacks.length;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    SVGElement.prototype.getBoundingClientRect = vi.fn().mockReturnValue({
      top: 10,
      left: 10,
      bottom: 290,
      right: 690,
      width: 680,
      height: 280,
      x: 10,
      y: 10,
      toJSON: () => {},
    });
    useFlowStore.setState({ isSimulating: false, isPaused: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderChart = (props: Partial<React.ComponentProps<typeof InteractiveTrafficChart>> = {}) =>
    render(
      <InteractiveTrafficChart
        profile={profile}
        colorMode="dark"
        isApplied={false}
        onUpdatePoint={vi.fn()}
        onUpdateName={vi.fn()}
        {...props}
      />
    );

  it('ignores point drags and name changes while simulation is running', () => {
    useFlowStore.setState({ isSimulating: true });
    const onUpdateName = vi.fn();
    renderChart({ onUpdateName });

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'));
    fireEvent.click(screen.getByTestId('mock-name-btn'));

    expect(onUpdateName).not.toHaveBeenCalled();
  });

  it('updates the profile name while editing is unlocked', () => {
    const onUpdateName = vi.fn();
    renderChart({ onUpdateName });

    fireEvent.click(screen.getByTestId('mock-name-btn'));

    expect(onUpdateName).toHaveBeenCalledWith('changed-name');
  });

  it('ignores resample confirmation when no interval is pending or simulation is running', () => {
    const onUpdateProfile = vi.fn();
    renderChart({ onUpdateProfile });

    fireEvent.click(screen.getByTestId('mock-confirm-resample'));
    expect(onUpdateProfile).not.toHaveBeenCalled();

    act(() => {
      useFlowStore.setState({ isSimulating: true });
    });
    fireEvent.click(screen.getByTestId('mock-confirm-resample'));
    expect(onUpdateProfile).not.toHaveBeenCalled();
  });

  it('runs the scheduled drag frame callback and flushes pending edits', () => {
    const onUpdatePoint = vi.fn();
    const { container } = renderChart({ onUpdatePoint });

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'), { pointerId: 1, clientY: 120 });
    expect(screen.getByTestId('interactive-user-drag-indicator')).toBeDefined();
    const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
    fireEvent.pointerMove(overlay, { clientY: 120, bubbles: true });

    expect(rafCallbacks).toHaveLength(1);
    expect(onUpdatePoint).toHaveBeenCalledTimes(1);

    act(() => {
      rafCallbacks[0](0);
    });

    expect(onUpdatePoint).toHaveBeenCalledTimes(1);
  });

  it('skips flushing pending drags when simulation starts before the frame callback runs', () => {
    const onUpdatePoint = vi.fn();
    const { container } = renderChart({ onUpdatePoint });

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'));
    const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
    fireEvent.pointerMove(overlay, { clientY: 120, bubbles: true });
    expect(onUpdatePoint).toHaveBeenCalledTimes(1);

    act(() => {
      useFlowStore.setState({ isSimulating: true });
    });
    act(() => {
      rafCallbacks[0](0);
    });

    expect(onUpdatePoint).toHaveBeenCalledTimes(1);
  });

  it('cancels an in-flight drag frame on unmount', () => {
    const { unmount } = renderChart();

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'));
    const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
    fireEvent.pointerMove(overlay, { clientY: 120, bubbles: true });
    expect(rafCallbacks).toHaveLength(1);

    unmount();
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
  });

  it('uses daily or empty fallback data when hourly values are missing', () => {
    const dailyProfile = {
      ...profile,
      hourly: undefined,
      daily: { '00:00': 100, '01:00': 200 },
    } as unknown as InternetProfileItem;
    const first = renderChart({ profile: dailyProfile });
    expect(screen.getByTestId('interactive-chart-canvas-overlay')).toBeDefined();
    first.unmount();

    const emptyProfile = { ...profile, hourly: undefined } as unknown as InternetProfileItem;
    renderChart({ profile: emptyProfile });
    expect(screen.getByTestId('interactive-chart-canvas-overlay')).toBeDefined();
  });

  it('skips onUpdateProfile when sub-hourly hydration adds no keys', () => {
    const onUpdateProfile = vi.fn();
    const mutableProfile: InternetProfileItem = {
      ...profile,
      hourly: { ...profile.hourly },
    };
    renderChart({ profile: mutableProfile, onUpdateProfile });

    for (let minute = 0; minute < 1440; minute += 30) {
      const hour = String(Math.floor(minute / 60)).padStart(2, '0');
      const mins = String(minute % 60).padStart(2, '0');
      mutableProfile.hourly[`${hour}:${mins}`] = 100;
    }
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '30' } });

    expect(onUpdateProfile).not.toHaveBeenCalled();
  });

  it('does not schedule a second frame for rapid pointer moves', () => {
    const onUpdatePoint = vi.fn();
    renderChart({ onUpdatePoint });

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'), { pointerId: 1, clientY: 120 });
    const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
    fireEvent.pointerMove(overlay, { clientY: 120, bubbles: true });
    fireEvent.pointerMove(overlay, { clientY: 140, bubbles: true });
    expect(rafCallbacks).toHaveLength(1);

    act(() => {
      rafCallbacks[0](0);
    });
    expect(onUpdatePoint).toHaveBeenCalledTimes(2);
  });

  it('skips flushing pending drags on pointer up while simulation is running', () => {
    const onUpdatePoint = vi.fn();
    renderChart({ onUpdatePoint });
    act(() => {
      useFlowStore.setState({ isSimulating: true });
    });

    fireEvent.pointerUp(screen.getByTestId('interactive-chart-canvas-overlay'), { pointerId: 1 });
    expect(onUpdatePoint).not.toHaveBeenCalled();
  });

  it('handles a pointer-up callback without an event while dragging', () => {
    renderChart();

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'));
    expect(screen.getByTestId('interactive-user-drag-indicator')).toBeDefined();
    fireEvent.click(screen.getByTestId('mock-pointer-up-no-event'));
    expect(screen.queryByTestId('interactive-user-drag-indicator')).toBeNull();
  });
});
