import { memo, useMemo } from 'react';
import type { TimeRangeFilter } from './types';
import { useChartHoverState } from './chartScalesHooks';
import { SystemMonitorScrubber, type ScrubberSeriesValue } from './Scrubber';

interface SystemMonitorChartInteractionProps {
  readonly interval?: TimeRangeFilter;
  readonly capacity: number;
  readonly isDark: boolean;
  readonly buildScrubberValues: (hoverPercent: number, capacity: number) => ScrubberSeriesValue[];
}

/**
 * Isolated hover/scrubber layer. Keeping hover state here means mouse movement
 * re-renders only this overlay, not the memoized chart shell, grid and canvas.
 */
export const SystemMonitorChartInteraction = memo(({
  interval,
  capacity,
  isDark,
  buildScrubberValues,
}: SystemMonitorChartInteractionProps) => {
  const { hoverState, handleMouseMove, handleMouseLeave } = useChartHoverState(interval);
  const scrubberValues = useMemo(() => {
    if (!hoverState) return [];
    return buildScrubberValues(hoverState.percent, capacity);
  }, [hoverState, buildScrubberValues, capacity]);

  return (
    <div
      data-testid="system-monitor-chart-interaction"
      className="absolute inset-0 z-20 cursor-crosshair"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {hoverState && (
        <SystemMonitorScrubber
          hoverPercent={hoverState.percent}
          timeLabel={hoverState.timeLabel}
          values={scrubberValues}
          isDark={isDark}
        />
      )}
    </div>
  );
});

SystemMonitorChartInteraction.displayName = 'SystemMonitorChartInteraction';
