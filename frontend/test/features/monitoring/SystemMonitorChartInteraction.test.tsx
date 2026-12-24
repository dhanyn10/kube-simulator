import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { SystemMonitorInteractiveChart } from '@/features/monitoring/SystemMonitorInteractiveChart';

describe('SystemMonitorInteractiveChart hover interaction', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('coalesces production mousemove updates through requestAnimationFrame and cancels on leave', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const frames: FrameRequestCallback[] = [];
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    const cancelSpy = vi.fn();
    vi.stubGlobal('requestAnimationFrame', rafSpy);
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);

    const { container } = render(
      <SystemMonitorInteractiveChart
        maxVal={100}
        series={[{ id: 'cpu', color: '#3b82f6', data: [10, 20, 30] }]}
        buildScrubberValues={() => [{ id: 'cpu', label: 'cpu', color: '#3b82f6', value: '20' }]}
        heightClass="h-40"
      />
    );

    const interaction = container.querySelector('[data-testid="system-monitor-chart-interaction"]') as HTMLElement;
    expect(interaction).not.toBeNull();
    vi.spyOn(interaction, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 200,
      width: 1000,
      height: 200,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    fireEvent.mouseMove(interaction, { clientX: 500 });
    expect(rafSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Snapshot')).toBeNull();

    act(() => {
      frames[0]?.(0);
    });
    expect(screen.getByText('Snapshot')).toBeDefined();

    fireEvent.mouseMove(interaction, { clientX: 600 });
    fireEvent.mouseLeave(interaction);
    expect(cancelSpy).toHaveBeenCalled();
    expect(screen.queryByText('Snapshot')).toBeNull();
  });
});
