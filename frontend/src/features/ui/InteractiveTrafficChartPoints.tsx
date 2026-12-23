import React from 'react';
import { classNames } from '@/lib/utils';
import type { ChartPoint } from './kubechartTypes';
import { calculateDynamicLabelStep } from './kubechartInteraction';
import { getGuideLineStroke, getPointFillClass } from './profileChartHelpers';
import { InteractiveTrafficChartTooltip } from './InteractiveTrafficChartTooltip';

interface InteractiveTrafficChartPointsProps {
  readonly points: ChartPoint[];
  readonly draggingHour: string | null;
  readonly isSimulating: boolean;
  readonly isApplied?: boolean;
  readonly minuteIdx: number;
  readonly isRed?: boolean;
  readonly colorMode: string;
  readonly padTop: number;
  readonly chartWidth: number;
  readonly chartHeight: number;
  readonly onPointerDown: (hour: string, e: React.PointerEvent) => void;
}

const InteractiveTrafficChartPointsInner: React.FC<InteractiveTrafficChartPointsProps> = ({
  points,
  draggingHour,
  isSimulating,
  isApplied,
  minuteIdx,
  isRed,
  colorMode,
  padTop,
  chartWidth,
  chartHeight,
  onPointerDown,
}) => {
  // Dynamic label step calculation so time labels adapt cleanly as zoom/interval changes like Google Maps
  const labelStep = calculateDynamicLabelStep(chartWidth, points.length, 50);

  return (
    <>
      {points.map((pt, idx) => {
        const isDraggingThis = draggingHour === pt.hour;
        const isSimulatingActive = !draggingHour && isSimulating && isApplied && pt.minuteIdx === minuteIdx;
        const isSameHour = pt.minuteIdx === minuteIdx;
        const showLabel = idx % labelStep === 0 || idx === points.length - 1;

        const guideLineStroke = getGuideLineStroke(false, isSimulatingActive, isSameHour, isRed);
        const pointFillClass = getPointFillClass(false, false, false, isDraggingThis, isRed);

        return (
          <g key={`pt-${pt.hour}`}>
            {/* Vertical Guide Line when dragging or active simulation tick */}
            {(isDraggingThis || isSimulatingActive) && (
              <line
                x1={pt.x}
                y1={padTop}
                x2={pt.x}
                y2={padTop + chartHeight}
                stroke={guideLineStroke}
                strokeDasharray="2 2"
                strokeWidth={isSimulatingActive ? "2" : "1.5"}
              />
            )}

            {/* Touch target for drag ease across all interval points */}
            <circle
              cx={pt.x}
              cy={pt.y}
              r="10"
              className="fill-transparent cursor-ns-resize"
              onPointerDown={(e) => onPointerDown(pt.hour, e)}
            />

            {/* Point Indicator Dot */}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={3}
              className={classNames(
                "cursor-ns-resize transition-all",
                isDraggingThis ? pointFillClass : "fill-blue-500/70 hover:fill-blue-400"
              )}
              strokeWidth="1.5"
              onPointerDown={(e) => onPointerDown(pt.hour, e)}
            />

            {/* Tooltip Card directly on chart when dragging point */}
            {isDraggingThis && (
              <InteractiveTrafficChartTooltip
                x={pt.x}
                y={pt.y}
                label={`${pt.hour} • ${pt.val.toLocaleString()}`}
                colorMode={colorMode}
                padTop={padTop}
              />
            )}

            {/* Time Label */}
            {showLabel && (
              <text
                x={pt.x}
                y={padTop + chartHeight + 20}
                textAnchor="middle"
                className={classNames(
                  "text-[9px] font-bold font-mono tracking-wider select-none",
                  colorMode === 'dark' ? "fill-slate-400" : "fill-slate-600"
                )}
              >
                {pt.hour}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
};

export const InteractiveTrafficChartPoints = React.memo(InteractiveTrafficChartPointsInner);
