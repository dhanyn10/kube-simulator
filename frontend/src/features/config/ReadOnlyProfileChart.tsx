import { useId, useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  calculateMinutePoint,
  calculateMinuteIndexFromX,
  calculateProfileHoverData,
  computeChartLayout,
  detectProfileInterval,
  formatMinuteToHHMM,
  MINUTES_IN_DAY,
  type InternetProfileItem,
  type ProfileHoverData,
} from '@/features/ui/kubechart';
import { useFlowStore } from '@/store/useFlowStore';

/**
 * Calculates hover line stroke color based on hover state and error status.
 */
const getHoverDotStroke = (isHoveredSameHour: boolean, isRed?: boolean): string => {
  if (isHoveredSameHour) {
    return isRed ? '#f43f5e' : '#10b981';
  }
  return '#60a5fa';
};

/**
 * Calculates hover dot fill class based on hover state and error status.
 */
const getHoverDotClass = (isHoveredSameHour: boolean, isRed?: boolean): string => {
  if (isHoveredSameHour) {
    if (isRed) {
      return 'fill-rose-500 stroke-white dark:stroke-slate-900';
    }
    return 'fill-emerald-400 stroke-white dark:stroke-slate-900';
  }
  return 'fill-blue-300 stroke-white dark:stroke-slate-900';
};

export const ReadOnlyProfileChart = ({
  profile,
  currentHourIndex,
  currentMinuteIndex,
  isRed,
  onSeekMinute
}: {
  readonly profile: InternetProfileItem;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed?: boolean;
  readonly onSeekMinute?: (targetMinute: number) => void;
}) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);
  const rawGradientId = useId();
  const gradientId = `sidebar-grad-${rawGradientId.replaceAll(':', '')}`;

  const width = 240;
  const height = 80;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 8;
  const padBottom = 8;

  const intervalMinutes = useMemo(
    () => detectProfileInterval(profile.hourly || profile.daily || {}),
    [profile.hourly, profile.daily]
  );

  const { points, values, pathD, areaD, minVal, maxVal, chartWidth, chartHeight } = useMemo(
    () =>
      computeChartLayout(profile, {
        width,
        height,
        padding: { padLeft, padRight, padTop, padBottom },
        intervalMinutes
      }),
    [profile.hourly, profile.daily, intervalMinutes]
  );

  const { minValue, maxValue } = useMemo(() => {
    if (values.length === 0) {
      return { minValue: 0, maxValue: 0 };
    }
    let min = values[0];
    let max = values[0];
    for (const value of values) {
      if (value < min) min = value;
      if (value > max) max = value;
    }
    return { minValue: min, maxValue: max };
  }, [values]);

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

  const handleClick = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rectWidth = rect.width || width;
    const mouseX = e.clientX - rect.left;
    // The overlay starts at padLeft, so map 0..chartWidth directly to 0..1440 minutes.
    const minIdx = calculateMinuteIndexFromX(mouseX, rectWidth, chartWidth, 0, 0, chartWidth);
    onSeekMinute?.(minIdx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGRectElement>) => {
    if (!onSeekMinute) return;
    const step = e.shiftKey ? 60 : 15;
    const maxMinute = MINUTES_IN_DAY - 1;
    let target: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      target = Math.max(0, minuteIdx - step);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      target = Math.min(maxMinute, minuteIdx + step);
    } else if (e.key === 'Home') {
      target = 0;
    } else if (e.key === 'End') {
      target = maxMinute;
    }
    if (target === null) return;
    e.preventDefault();
    onSeekMinute(target);
  };

  let trafficStatsContent: React.ReactNode;
  if (hoverData) {
    trafficStatsContent = (
      <>Traffic ({hoverData.hourStr}): <strong className="text-blue-400">{hoverData.val.toLocaleString()} req/min</strong></>
    );
  } else if (isSimulating) {
    trafficStatsContent = (
      <>Traffic ({currentPt.hour}): <strong className="text-emerald-400 font-bold">{currentPt.val.toLocaleString()} req/min</strong></>
    );
  } else {
    trafficStatsContent = (
      <>Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{minValue.toLocaleString()}</strong></>
    );
  }

  return (
    <div
      className={classNames(
        "p-2.5 rounded-lg border space-y-1.5",
        isDark ? "bg-slate-900/60 border-blue-500/30" : "bg-blue-50/40 border-blue-200"
      )}
      data-testid="profile-chart-preview"
    >
      <div className="flex items-center justify-between text-[11px] font-bold">
        <div className="flex items-center gap-1.5 text-blue-500">
          <Activity size={13} className="shrink-0" />
          <span className="truncate max-w-[140px]">{profile.name}</span>
        </div>
        {isSimulating && (
          <span className={classNames(
            "text-[10px] font-mono font-extrabold flex items-center gap-1 badge-chip",
            isDark
              ? "text-emerald-400 bg-emerald-950/60 border-emerald-500/30"
              : "text-emerald-700 bg-emerald-50 border-emerald-300"
          )}>
            <span className={classNames("w-1.5 h-1.5 rounded-full animate-pulse", isDark ? "bg-emerald-400" : "bg-emerald-600")} />
            {currentPt.hour}
          </span>
        )}
      </div>

      <div className="relative w-full h-16">
        <svg
          role="img"
          aria-label="Data traffic profile chart"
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

          {/* Active Simulation Traffic Position Dot (shown when not hovering) */}
          {!hoverData && (
            <g key={`traffic-dot-sidebar-active-${minuteIdx}`} data-testid="active-traffic-dot" className="group/dot cursor-pointer">
              <circle cx={currentPt.x} cy={currentPt.y} r="8" className="fill-transparent" />
              <circle
                cx={currentPt.x}
                cy={currentPt.y}
                r="4.5"
                className={isRed ? "fill-rose-500 stroke-white dark:stroke-slate-900 transition-transform group-hover/dot:scale-125" : "fill-blue-400 stroke-white dark:stroke-slate-900 transition-transform group-hover/dot:scale-125"}
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Hover Position Dot & Guide Line */}
          {hoverData && (
            <g key={`traffic-dot-sidebar-hover-${hoverData.minuteIndex}`} data-testid="hover-traffic-dot" className="pointer-events-none">
              <line x1={hoverData.x} y1={padTop} x2={hoverData.x} y2={padTop + chartHeight} stroke={getHoverDotStroke(hoverData.pointMinuteIndex === minuteIdx, isRed)} strokeDasharray="2 2" strokeWidth="1" />
              <circle
                cx={hoverData.x}
                cy={hoverData.y}
                r="5"
                className={getHoverDotClass(hoverData.pointMinuteIndex === minuteIdx, isRed)}
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Strict Graph Canvas Hover Overlay Rect */}
          <rect
            data-testid="readonly-chart-canvas-overlay"
            x={padLeft}
            y={padTop}
            width={chartWidth}
            height={chartHeight}
            tabIndex={0}
            role="slider"
            aria-label="Seek simulation time on traffic profile chart"
            aria-valuemin={0}
            aria-valuemax={MINUTES_IN_DAY - 1}
            aria-valuenow={Math.max(0, Math.min(MINUTES_IN_DAY - 1, minuteIdx))}
            aria-valuetext={formatMinuteToHHMM(minuteIdx)}
            className="fill-transparent cursor-pointer pointer-events-auto outline-none focus-visible:stroke-blue-500 focus-visible:stroke-2"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
          />
        </svg>
      </div>

      <div className={classNames("flex justify-between items-center text-[9px] font-mono pt-0.5 border-t", isDark ? "border-slate-800 text-slate-400" : "border-blue-200/60 text-slate-600")}>
        <span>{trafficStatsContent}</span>
        <span>Peak: <strong className="text-blue-500">{maxValue.toLocaleString()}</strong></span>
      </div>
    </div>
  );
};
