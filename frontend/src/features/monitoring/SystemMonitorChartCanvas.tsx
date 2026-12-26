import { memo, type MouseEvent, type ReactNode } from 'react';
import { classNames } from '@/lib/utils';
import type { XAxisTick, YAxisScaleTick } from './chartAxisHelpers';
import {
  SystemMonitorAxisBottom,
  SystemMonitorHorizontalGrid,
  SystemMonitorVerticalGrid,
  SystemMonitorYScaleOverlay,
} from './ChartAxisPrimitives';

interface SystemMonitorChartCanvasProps {
  heightClass?: string;
  isDark?: boolean;
  xTicks: XAxisTick[];
  yScaleTicks: YAxisScaleTick[];
  xAxisUnit?: string;
  isEmpty?: boolean;
  emptyText?: string;
  overlay?: ReactNode;
  interactionLayer?: ReactNode;
  children?: ReactNode;
  onMouseMove?: (event: MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: (event: MouseEvent<HTMLDivElement>) => void;
}

/**
 * Canvas container for the chart: renders grids + empty state + custom overlay + children
 * (e.g. interactive chart), with pointer-event handling.
 */
export const SystemMonitorChartCanvas = memo(({
  heightClass = 'h-28',
  isDark = true,
  xTicks,
  yScaleTicks,
  xAxisUnit,
  isEmpty = false,
  emptyText = 'No data available',
  overlay,
  interactionLayer,
  children,
  onMouseMove,
  onMouseLeave,
}: SystemMonitorChartCanvasProps) => (
  <>
    <div
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={classNames(
        heightClass,
        "w-full rounded border relative overflow-hidden flex items-center justify-center transition-colors",
        isDark ? "bg-[#111217] border-[#22252b]" : "bg-slate-50 border-slate-200"
      )}
    >
      <SystemMonitorHorizontalGrid isDark={isDark} />
      <SystemMonitorVerticalGrid xTicks={xTicks} isDark={isDark} />
      <SystemMonitorYScaleOverlay ticks={yScaleTicks} isDark={isDark} />
      {overlay}
      {isEmpty ? (
        <span className="text-xs font-mono text-slate-500">{emptyText}</span>
      ) : (
        children
      )}
      {interactionLayer}
    </div>
    <SystemMonitorAxisBottom xTicks={xTicks} isDark={isDark} unit={xAxisUnit} />
  </>
));

SystemMonitorChartCanvas.displayName = 'SystemMonitorChartCanvas';
