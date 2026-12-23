import React, { useId } from 'react';
import { classNames } from '@/lib/utils';
import type { ChartPoint, ProfileHoverData } from './kubechartTypes';
import type { TrafficYAxisTick } from './interactiveTrafficChartConfig';
import { ActiveTrafficIndicator, HoverMinuteIndicator } from './InteractiveTrafficChartIndicators';
import { InteractiveTrafficChartPoints } from './InteractiveTrafficChartPoints';

interface InteractiveTrafficChartSvgProps {
  readonly svgRef: React.RefObject<SVGSVGElement | null>;
  readonly profileName: string;
  readonly width: number;
  readonly height: number;
  readonly zoomScale: number;
  readonly colorMode: string;
  readonly padLeft: number;
  readonly padRight: number;
  readonly padTop: number;
  readonly chartWidth: number;
  readonly chartHeight: number;
  readonly yTicks: TrafficYAxisTick[];
  readonly areaD: string;
  readonly pathD: string;
  readonly points: ChartPoint[];
  readonly minuteIdx: number;
  readonly activeMinutePt: { x: number; y: number; val: number; hour: string };
  readonly hoverData: ProfileHoverData | null;
  readonly draggingHour: string | null;
  readonly isSimulating: boolean;
  readonly isPaused?: boolean;
  readonly isApplied?: boolean;
  readonly isRed?: boolean;
  readonly onPointerMove: (e: React.PointerEvent) => void;
  readonly onPointerUp: (e: React.PointerEvent) => void;
  readonly onPointerCancel: (e: React.PointerEvent) => void;
  readonly onKeyboardKeyDown: (e: React.KeyboardEvent<SVGRectElement>) => void;
  readonly onGraphPointerMove: (e: React.PointerEvent<SVGRectElement>) => void;
  readonly onGraphPointerLeave: () => void;
  readonly onPointPointerDown: (hour: string, e: React.PointerEvent) => void;
}

export const InteractiveTrafficChartSvg: React.FC<InteractiveTrafficChartSvgProps> = ({
  svgRef,
  profileName,
  width,
  height,
  zoomScale,
  colorMode,
  padLeft,
  padRight,
  padTop,
  chartWidth,
  chartHeight,
  yTicks,
  areaD,
  pathD,
  points,
  minuteIdx,
  activeMinutePt,
  hoverData,
  draggingHour,
  isSimulating,
  isPaused,
  isApplied,
  isRed,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onKeyboardKeyDown,
  onGraphPointerMove,
  onGraphPointerLeave,
  onPointPointerDown,
}) => {
  const rawGradientId = useId();
  const gradientId = `detail-gradient-${rawGradientId.replaceAll(':', '')}`;

  return (
  <svg
    ref={svgRef}
    role="img"
    aria-label={`${profileName} interactive traffic profile chart`}
    viewBox={`0 0 ${width} ${height}`}
    style={{
      width: zoomScale > 100 ? `${width}px` : '100%',
      minWidth: '100%',
      height: `${height}px`
    }}
    preserveAspectRatio="none"
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={onPointerCancel}
    className="overflow-visible select-none touch-none cursor-ns-resize"
  >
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

    {/* Strict Graph Canvas Hover Overlay Rect (detects pointer strictly inside graph bounds) */}
    <rect
      data-testid="interactive-chart-canvas-overlay"
      x={padLeft}
      y={padTop}
      width={chartWidth}
      height={chartHeight}
      tabIndex={0}
      aria-label="Traffic profile chart. Use left and right arrows to select a time point, up and down arrows to adjust its traffic value, and Escape to clear selection."
      className="fill-transparent cursor-ns-resize pointer-events-auto outline-none focus-visible:stroke-blue-500 focus-visible:stroke-2"
      onPointerMove={onGraphPointerMove}
      onPointerLeave={onGraphPointerLeave}
      onKeyDown={onKeyboardKeyDown}
    />

    {/* Minute-level Active Traffic Indicator Dot (shown while running or paused, not hovering/dragging) */}
    {(isSimulating || isPaused) && isApplied && !hoverData && !draggingHour && (
      <ActiveTrafficIndicator
        key={`interactive-active-traffic-dot-${minuteIdx}`}
        point={activeMinutePt}
        isRed={isRed}
        isPaused={isPaused && !isSimulating}
        padTop={padTop}
        chartHeight={chartHeight}
      />
    )}

    {/* Minute-level Hover Indicator (Only 1 dot rendered, 100% aligned with cursor X position) */}
    {!draggingHour && hoverData && (
      <HoverMinuteIndicator
        key={`interactive-hover-minute-${hoverData.hourStr}`}
        hoverData={hoverData}
        colorMode={colorMode}
        padTop={padTop}
        chartHeight={chartHeight}
      />
    )}

    {/* Interactive Data points & X-axis Hour/Time labels */}
    <InteractiveTrafficChartPoints
      points={points}
      draggingHour={draggingHour}
      isSimulating={isSimulating}
      isApplied={isApplied}
      minuteIdx={minuteIdx}
      isRed={isRed}
      colorMode={colorMode}
      padTop={padTop}
      chartWidth={chartWidth}
      chartHeight={chartHeight}
      onPointerDown={onPointPointerDown}
    />
  </svg>
  );
};
