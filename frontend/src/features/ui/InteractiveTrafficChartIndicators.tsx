import React from 'react';
import type { ProfileHoverData } from './kubechartTypes';
import { InteractiveTrafficChartTooltip } from './InteractiveTrafficChartTooltip';

interface ActiveTrafficIndicatorProps {
  readonly point: { x: number; y: number; val: number; hour: string };
  readonly isRed?: boolean;
  readonly isPaused?: boolean;
  readonly padTop: number;
  readonly chartHeight: number;
}

export const ActiveTrafficIndicator: React.FC<ActiveTrafficIndicatorProps> = ({
  point,
  isRed,
  isPaused,
  padTop,
  chartHeight,
}) => {
  let lineStroke = '#10b981';
  let dotClass = 'fill-emerald-400 stroke-white dark:stroke-slate-900';
  if (isRed) {
    lineStroke = '#f43f5e';
    dotClass = 'fill-rose-500 stroke-white dark:stroke-slate-900';
  } else if (isPaused) {
    lineStroke = '#f59e0b';
    dotClass = 'fill-amber-400 stroke-white dark:stroke-slate-900';
  }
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
      <title>{`${isPaused ? 'Paused - ' : ''}${point.hour} - ${point.val.toLocaleString()} req/min`}</title>
    </g>
  );
};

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
