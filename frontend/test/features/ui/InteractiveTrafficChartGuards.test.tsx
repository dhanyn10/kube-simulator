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
    const { container, unmount } = renderChart();

    fireEvent.pointerDown(screen.getByTestId('mock-point-btn'));
    const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
    fireEvent.pointerMove(overlay, { clientY: 120, bubbles: true });
    expect(rafCallbacks).toHaveLength(1);

    unmount();
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
  });
});
