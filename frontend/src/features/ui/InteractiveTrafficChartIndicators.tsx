import React from 'react';
import type { ProfileHoverData } from './kubechartTypes';
import { InteractiveTrafficChartTooltip } from './InteractiveTrafficChartTooltip';

export interface ActiveTrafficIndicatorProps {
  readonly point: { x: number; y: number; val: number; hour: string };
  readonly isRed?: boolean;
  readonly padTop: number;
  readonly chartHeight: number;
}

export const ActiveTrafficIndicator: React.FC<ActiveTrafficIndicatorProps> = ({
  point,
  isRed,
  padTop,
  chartHeight,
}) => (
  <g data-testid="interactive-active-traffic-dot">
    <line
      x1={point.x}
      y1={padTop}
      x2={point.x}
      y2={padTop + chartHeight}
      stroke={isRed ? '#f43f5e' : '#10b981'}
      strokeDasharray="2 2"
      strokeWidth="2"
    />
    <circle cx={point.x} cy={point.y} r="8" className="fill-transparent" />
    <circle
      cx={point.x}
      cy={point.y}
      r="5"
      className={isRed ? "fill-rose-500 stroke-white dark:stroke-slate-900" : "fill-emerald-400 stroke-white dark:stroke-slate-900"}
      strokeWidth="1.5"
    />
    <title>{`${point.hour} - ${point.val.toLocaleString()} req/min`}</title>
  </g>
);

export interface HoverMinuteIndicatorProps {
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
