import React, { memo } from 'react';
import { useFlowStore } from '@/store';
import type { InternetProfileItem } from './kubechart';
import { useProfileChartModel } from './useProfileChartModel';
import { ProfileChartCurve } from './ProfileChartCurve';
import {
  getActiveTrafficDotClass,
  getHoverDotClass,
  resolveTrafficDotState,
} from './profileChartHelpers';
import {
  resolveProfileMinuteIndex,
  useProfileChartInteraction,
} from './useProfileChartInteraction';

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
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isPaused = useFlowStore((state) => state.isPaused);
  const width = 220;
  const height = 55;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 10;

  const { points, pathD, areaD, minVal, maxVal, chartWidth, chartHeight } = useProfileChartModel({
    profile,
    width,
    height,
    padding: { padLeft, padRight, padTop, padBottom }
  });

  const minuteIdx = resolveProfileMinuteIndex(currentMinuteIndex, currentHourIndex);
  const { hoverData, currentPt, handlePointerMove, handlePointerLeave } = useProfileChartInteraction({
    points,
    minuteIdx,
    minVal,
    maxVal,
    chartHeight,
    padTop,
    padLeft,
    chartWidth
  });
  const currentVal = currentPt.val;
  const currentHour = currentPt.hour;
  const dotState = resolveTrafficDotState({ isSimulating, isPaused, isApplied });

  return (
    <div className="relative w-full h-12 my-1">
      <svg
        role="img"
        aria-label={`${profile.name} mini traffic profile preview`}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible cursor-pointer select-none"
      >
        <ProfileChartCurve areaD={areaD} pathD={pathD} idPrefix="miniGrad" />

        {/* Traffic Position Dot for Applied Profile (shown when not hovering) */}
        {dotState.visible && !hoverData && (
          <g
            key={`mini-traffic-dot-active-${minuteIdx}`}
            data-testid="mini-active-traffic-dot"
            data-paused={dotState.paused ? 'true' : 'false'}
            className="group/minidot cursor-pointer"
          >
            <circle cx={currentPt.x} cy={currentPt.y} r="8" className="fill-transparent" />
            <circle
              cx={currentPt.x}
              cy={currentPt.y}
              r="3.5"
              className={`${getActiveTrafficDotClass(isRed, dotState.paused)} transition-transform group-hover/minidot:scale-125`}
              strokeWidth="1.5"
            />
            <title>{`${dotState.paused ? 'Paused - ' : ''}${currentHour} - ${currentVal.toLocaleString()} req/min`}</title>
          </g>
        )}

        {/* Hover Position Indicator Dot (Only 1 dot rendered, 100% aligned with cursor X position) */}
        {hoverData && (
          <g key={`mini-traffic-dot-hover-${hoverData.minuteIndex}`} data-testid="mini-hover-traffic-dot" className="cursor-pointer pointer-events-none">
            <circle
              cx={hoverData.x}
              cy={hoverData.y}
              r="4"
              className={getHoverDotClass(hoverData.pointMinuteIndex === minuteIdx, isRed)}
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
