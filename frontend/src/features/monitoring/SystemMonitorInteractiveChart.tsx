import { memo, type ReactNode } from 'react';
import { TimeRangeFilter } from './types';
import type { ScrubberSeriesValue } from './Scrubber';
import { SystemMonitorCanvasRenderer, type CanvasSeriesItem } from './CanvasRenderer';
import { useChartScales } from './chartScalesHooks';
import { getIntervalCapacity } from './chartAxisHelpers';
import { SystemMonitorChartCanvas } from './SystemMonitorChartCanvas';
import { SystemMonitorChartInteraction } from './SystemMonitorChartInteraction';

interface SystemMonitorInteractiveChartProps {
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
  const { yScale, xTicks, xAxisUnit } = useChartScales(maxVal, yUnit, interval);
  const capacity = getIntervalCapacity(interval);

  return (
    <SystemMonitorChartCanvas
      heightClass={heightClass}
      isDark={isDark}
      xTicks={xTicks}
      xAxisUnit={xAxisUnit}
      yScaleTicks={yScale.ticks}
      overlay={extraOverlay}
      interactionLayer={(
        <SystemMonitorChartInteraction
          interval={interval}
          capacity={capacity}
          isDark={isDark}
          buildScrubberValues={buildScrubberValues}
        />
      )}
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
