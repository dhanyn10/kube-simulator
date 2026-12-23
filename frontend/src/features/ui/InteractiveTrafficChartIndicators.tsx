import React, { memo } from 'react';
import type { ProfileHoverData } from './kubechartTypes';
import { getActiveTrafficDotClass } from './profileChartHelpers';
import { InteractiveTrafficChartTooltip } from './InteractiveTrafficChartTooltip';

interface ChartIndicatorPoint {
  readonly x: number;
  readonly y: number;
  readonly val?: number;
  readonly hour?: string;
}

interface ActiveTrafficIndicatorProps {
  readonly point: ChartIndicatorPoint & { readonly val: number; readonly hour: string };
  readonly isRed?: boolean;
  readonly isPaused?: boolean;
  readonly actualTraffic?: number;
  readonly padTop: number;
  readonly chartHeight: number;
}

export const ActiveTrafficIndicator = memo(function ActiveTrafficIndicator({
  point,
  isRed,
  isPaused,
  actualTraffic,
  padTop,
  chartHeight,
}: ActiveTrafficIndicatorProps) {
  let lineStroke = '#10b981';
  if (isRed) {
    lineStroke = '#f43f5e';
  } else if (isPaused) {
    lineStroke = '#f59e0b';
  }
  const hasActual = typeof actualTraffic === 'number' && Number.isFinite(actualTraffic);
  const actualLabel = hasActual ? ` - Actual: ${Math.round(actualTraffic).toLocaleString()} req/min` : '';
  const dotClass = getActiveTrafficDotClass(isRed, isPaused);
  return (
    <g data-testid="interactive-active-traffic-dot" data-paused={isPaused ? 'true' : 'false'}>
      <line
        x1={point.x}
        y1={padTop}
        x2={point.x}
        y2={padTop + chartHeight}
        stroke={lineStroke}
        strokeDasharray="2 2"
        strokeWidth="2"
      />
      <circle cx={point.x} cy={point.y} r="8" className="fill-transparent" />
      <circle cx={point.x} cy={point.y} r="5" className={dotClass} strokeWidth="1.5" />
      <title>{`${isPaused ? 'Paused - ' : ''}${point.hour} - ${point.val.toLocaleString()} req/min${actualLabel}`}</title>
    </g>
  );
});

interface UserDragIndicatorProps {
  readonly point: ChartIndicatorPoint;
  readonly padTop: number;
  readonly chartHeight: number;
}

/** Blue marker showing where the user is currently editing the curve. */
export const UserDragIndicator = memo(function UserDragIndicator({
  point,
  padTop,
  chartHeight,
}: UserDragIndicatorProps) {
  return (
    <g data-testid="interactive-user-drag-indicator" className="pointer-events-none">
      <line
        x1={point.x}
        y1={padTop}
        x2={point.x}
        y2={padTop + chartHeight}
        stroke="#60a5fa"
        strokeDasharray="2 2"
        strokeWidth="1.5"
      />
      <circle cx={point.x} cy={point.y} r="7" className="fill-blue-500/20 stroke-blue-400" strokeWidth="1.5" />
      <circle cx={point.x} cy={point.y} r="3" className="fill-blue-400 stroke-white dark:stroke-slate-900" strokeWidth="1" />
    </g>
  );
});

interface HoverMinuteIndicatorProps {
  readonly hoverData: ProfileHoverData;
  readonly colorMode: string;
  readonly padTop: number;
  readonly chartHeight: number;
}

export const HoverMinuteIndicator: React.FC<HoverMinuteIndicatorProps> = ({
  hoverData,
  colorMode,
  padTop,
  chartHeight,
}) => (
  <g data-testid="interactive-hover-minute-indicator" className="pointer-events-none">
    <line
      x1={hoverData.x}
      y1={padTop}
      x2={hoverData.x}
      y2={padTop + chartHeight}
      stroke="#3b82f6"
      strokeDasharray="2 2"
      strokeWidth="1.5"
    />
    <circle cx={hoverData.x} cy={hoverData.y} r="8" className="fill-transparent" />
    <circle
      cx={hoverData.x}
      cy={hoverData.y}
      r="5"
      className="fill-blue-500 stroke-white dark:stroke-slate-900"
      strokeWidth="1.5"
    />
    <InteractiveTrafficChartTooltip
      x={hoverData.x}
      y={hoverData.y}
      label={`${hoverData.hourStr} • ${hoverData.val.toLocaleString()}`}
      colorMode={colorMode}
      padTop={padTop}
    />
  </g>
);
