import React, { memo, useId, useMemo, useState } from 'react';
import {
  calculateProfileChartData,
  calculateMinutePoint,
  calculateProfileHoverData,
  detectProfileInterval,
  type InternetProfileItem,
  type ProfileHoverData,
} from './kubechart';
import { getMiniHoverDotClass } from './profileChartHelpers';

export interface MiniCurvePreviewProps {
  readonly profile: InternetProfileItem;
  readonly isApplied?: boolean;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed?: boolean;
}

const MiniCurvePreviewInner: React.FC<MiniCurvePreviewProps> = ({
  profile,
  isApplied,
  currentHourIndex,
  currentMinuteIndex,
  isRed
}) => {
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);
  const rawGradientId = useId();
  const gradientId = `miniGrad-${rawGradientId.replaceAll(':', '')}`;

  const width = 220;
  const height = 55;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 10;

  const intervalMinutes = useMemo(
    () => detectProfileInterval(profile.hourly || profile.daily || {}),
    [profile.hourly, profile.daily]
  );

  const { points, pathD, areaD, minVal, maxVal, chartWidth, chartHeight } = useMemo(
    () =>
      calculateProfileChartData(
        profile,
        width,
        height,
        { padLeft, padRight, padTop, padBottom },
        intervalMinutes
      ),
    [profile.hourly, profile.daily, intervalMinutes]
  );

  let minuteIdx = 0;
  if (typeof currentMinuteIndex === 'number') {
    minuteIdx = currentMinuteIndex;
  } else if (typeof currentHourIndex === 'number') {
    minuteIdx = currentHourIndex * 60;
  }
  const currentPt = useMemo(
    () => calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop),
    [points, minuteIdx, minVal, maxVal, chartHeight, padTop]
  );
  const currentVal = currentPt.val;
  const currentHour = currentPt.hour;

  const handlePointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relativeX = e.clientX - rect.left;
    const relativeY = e.clientY - rect.top;

    const data = calculateProfileHoverData(
      relativeX,
      relativeY,
      rect.width,
      rect.height,
      padLeft,
      chartWidth,
      points
    );
    setHoverData(data);
  };

  const handlePointerLeave = () => {
    setHoverData(null);
  };

  return (
    <div className="relative w-full h-12 my-1">
      <svg
        role="img"
        aria-label={`${profile.name} mini traffic profile preview`}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible cursor-pointer select-none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill={`url(#${gradientId})`} />
        <path d={pathD} fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" />

        {/* Traffic Position Dot for Applied Profile (shown when not hovering) */}
        {isApplied && !hoverData && (
          <g key={`mini-traffic-dot-active-${minuteIdx}`} data-testid="mini-active-traffic-dot" className="group/minidot cursor-pointer">
            <circle cx={currentPt.x} cy={currentPt.y} r="8" className="fill-transparent" />
            <circle
              cx={currentPt.x}
              cy={currentPt.y}
              r="3.5"
              className={isRed ? "fill-rose-500 stroke-white dark:stroke-slate-900 transition-transform group-hover/minidot:scale-125" : "fill-blue-400 stroke-white dark:stroke-slate-900 transition-transform group-hover/minidot:scale-125"}
              strokeWidth="1.5"
            />
            <title>{`${currentHour} - ${currentVal.toLocaleString()} req/min`}</title>
          </g>
        )}

        {/* Hover Position Indicator Dot (Only 1 dot rendered, 100% aligned with cursor X position) */}
        {hoverData && (
          <g key={`mini-traffic-dot-hover-${hoverData.minuteIndex}`} data-testid="mini-hover-traffic-dot" className="cursor-pointer pointer-events-none">
            <circle
              cx={hoverData.x}
              cy={hoverData.y}
              r="4"
              className={getMiniHoverDotClass(hoverData.pointMinuteIndex === minuteIdx, isRed)}
              strokeWidth="1.5"
            />
            <title>{`${hoverData.hourStr} - ${hoverData.val.toLocaleString()} req/min`}</title>
          </g>
        )}

        {/* Strict Graph Canvas Hover Overlay Rect */}
        <rect
          data-testid="mini-chart-canvas-overlay"
          x={padLeft}
          y={padTop}
          width={chartWidth}
          height={chartHeight}
          className="fill-transparent cursor-pointer pointer-events-auto"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        />
      </svg>
    </div>
  );
};

export const MiniCurvePreview = memo(MiniCurvePreviewInner);
