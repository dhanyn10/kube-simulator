import { memo, useMemo, type ReactNode } from 'react';
import { TimeRangeFilter } from './types';
import { SystemMonitorScrubber, type ScrubberSeriesValue } from './Scrubber';
import { SystemMonitorCanvasRenderer, type CanvasSeriesItem } from './CanvasRenderer';
import { useInteractiveChartModel } from './chartScalesHooks';
import { SystemMonitorChartCanvas } from './SystemMonitorChartCanvas';

export interface SystemMonitorInteractiveChartProps {
  heightClass?: string;
  isDark?: boolean;
  interval?: TimeRangeFilter;
  maxVal: number;
  yUnit?: string;
  series: CanvasSeriesItem[];
  buildScrubberValues: (hoverPercent: number, capacity: number) => ScrubberSeriesValue[];
  isEmpty?: boolean;
  emptyText?: string;
  extraOverlay?: ReactNode;
}

export const SystemMonitorInteractiveChart = memo(({
  heightClass,
  isDark = true,
  interval,
  maxVal,
  yUnit = '',
  series,
  buildScrubberValues,
  isEmpty = false,
  emptyText,
  extraOverlay,
}: SystemMonitorInteractiveChartProps) => {
  const {
    yScale,
    xTicks,
    xAxisUnit,
    capacity,
    hoverState,
    handleMouseMove,
    handleMouseLeave,
  } = useInteractiveChartModel(maxVal, yUnit, interval);

  const scrubberValues = useMemo(() => {
    if (!hoverState) return [];
    return buildScrubberValues(hoverState.percent, capacity);
  }, [hoverState, buildScrubberValues, capacity]);

  return (
    <SystemMonitorChartCanvas
      heightClass={heightClass}
      isDark={isDark}
      xTicks={xTicks}
      xAxisUnit={xAxisUnit}
      yScaleTicks={yScale.ticks}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      overlay={
        <>
          {extraOverlay}
          {hoverState && (
            <SystemMonitorScrubber
              hoverPercent={hoverState.percent}
              timeLabel={hoverState.timeLabel}
              values={scrubberValues}
              isDark={isDark}
            />
          )}
        </>
      }
      isEmpty={isEmpty}
      emptyText={emptyText}
    >
      <SystemMonitorCanvasRenderer
        series={series}
        maxVal={maxVal}
        capacity={capacity}
      />
    </SystemMonitorChartCanvas>
  );
});

SystemMonitorInteractiveChart.displayName = 'SystemMonitorInteractiveChart';
