import React from 'react';
import { classNames } from '@/lib/utils';

export interface InteractiveTrafficChartTooltipProps {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly colorMode: string;
  readonly padTop: number;
}

export const InteractiveTrafficChartTooltip: React.FC<InteractiveTrafficChartTooltipProps> = ({
  x,
  y,
  label,
  colorMode,
  padTop,
}) => (
  <g transform={`translate(${x}, ${Math.max(padTop + 20, y - 32)})`}>
    <rect
      x="-45"
      y="-14"
      width="90"
      height="22"
      rx="6"
      className={classNames(
        "shadow-lg backdrop-blur-md",
        colorMode === 'dark' ? "fill-slate-900/90 stroke-blue-500/50" : "fill-white/95 stroke-blue-400"
      )}
      strokeWidth="1"
    />
    <text
      x="0"
      y="1"
      textAnchor="middle"
      className={classNames(
        "text-[10px] font-mono font-bold select-none",
        colorMode === 'dark' ? "fill-blue-400" : "fill-blue-600"
      )}
    >
      {label}
    </text>
  </g>
);
