import React, { memo, useId } from 'react';
import { classNames } from '@/lib/utils';
import type { TrafficYAxisTick } from './interactiveTrafficChartConfig';

export interface InteractiveTrafficChartStaticLayerProps {
  readonly width: number;
  readonly colorMode: string;
  readonly padLeft: number;
  readonly padRight: number;
  readonly padTop: number;
  readonly chartHeight: number;
  readonly yTicks: TrafficYAxisTick[];
  readonly areaD: string;
  readonly pathD: string;
}

/**
 * Memoized static SVG layer (gradient, grid lines, axes, area and curve).
 * Hover/drag/clock updates re-render only the indicators and points, not this layer.
 */
const InteractiveTrafficChartStaticLayerInner: React.FC<InteractiveTrafficChartStaticLayerProps> = ({
  width,
  colorMode,
  padLeft,
  padRight,
  padTop,
  chartHeight,
  yTicks,
  areaD,
  pathD,
}) => {
  const rawGradientId = useId();
  const gradientId = `detail-gradient-${rawGradientId.replaceAll(':', '')}`;

  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
        </linearGradient>
      </defs>

      {/* Y-axis horizontal grid lines */}
      {yTicks.map((tick) => (
        <g key={`y-tick-${tick.val}-${tick.y}`}>
          <line
            x1={padLeft}
            y1={tick.y}
            x2={width - padRight}
            y2={tick.y}
            stroke={colorMode === 'dark' ? '#334155' : '#e2e8f0'}
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <text
            x={padLeft - 8}
            y={tick.y + 3}
            textAnchor="end"
            className={classNames(
              "text-[10px] font-mono font-bold",
              colorMode === 'dark' ? "fill-slate-400" : "fill-slate-600"
            )}
          >
            {tick.val >= 1000 ? `${(tick.val / 1000).toFixed(1)}k` : tick.val}
          </text>
        </g>
      ))}

      {/* Axis main border lines */}
      <line
        x1={padLeft}
        y1={padTop}
        x2={padLeft}
        y2={padTop + chartHeight}
        stroke={colorMode === 'dark' ? '#475569' : '#cbd5e1'}
        strokeWidth="2"
      />
      <line
        x1={padLeft}
        y1={padTop + chartHeight}
        x2={width - padRight}
        y2={padTop + chartHeight}
        stroke={colorMode === 'dark' ? '#475569' : '#cbd5e1'}
        strokeWidth="2"
      />

      {/* Area fill */}
      <path d={areaD} fill={`url(#${gradientId})`} />

      {/* Curve line */}
      <path d={pathD} fill="none" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
};

export const InteractiveTrafficChartStaticLayer = memo(InteractiveTrafficChartStaticLayerInner);
