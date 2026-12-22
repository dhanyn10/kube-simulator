import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store/useFlowStore';
import {
  calculateProfileChartData,
  calculateYValueFromPointer,
  calculateMinutePoint,
  calculateProfileHoverData,
  detectProfileInterval,
  resampleProfileToInterval,
  type InternetProfileItem,
  type ProfileHoverData,
} from './kubechart';
import { hydrateSubHourlyPoints, hydrateMissingPoints } from './profileChartHydration';
import { ChartControlsBar, ResampleWarningOverlay } from './ProfileChartControls';
import {
  TRAFFIC_CHART_BASE_WIDTH,
  TRAFFIC_CHART_HEIGHT,
  TRAFFIC_CHART_PADDING,
  buildTrafficYAxisTicks,
} from './interactiveTrafficChartConfig';
import { InteractiveTrafficChartHeader } from './InteractiveTrafficChartHeader';
import { InteractiveTrafficChartSvg } from './InteractiveTrafficChartSvg';
import { useChartContainerWidth } from './useChartContainerWidth';
import { scheduleFrame, cancelFrame } from './trafficChartScheduling';
import { useTrafficChartKeyboard } from './useTrafficChartKeyboard';
import { applyAnchoredZoom } from './trafficChartZoomAnchor';

export interface InteractiveTrafficChartProps {
  readonly profile: InternetProfileItem;
  readonly colorMode: string;
  readonly isApplied?: boolean;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed?: boolean;
  readonly onUpdatePoint: (hour: string, newValue: number) => void;
  readonly onUpdateProfile?: (updatedProfile: InternetProfileItem) => void;
  readonly onUpdateName: (newName: string) => void;
}

export const InteractiveTrafficChart: React.FC<InteractiveTrafficChartProps> = ({
  profile,
  colorMode,
  isApplied,
  currentHourIndex,
  currentMinuteIndex,
  isRed,
  onUpdatePoint,
  onUpdateProfile,
  onUpdateName
}) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isDark = colorMode === 'dark';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { containerRef: scrollContainerRef, width: baseWidth } = useChartContainerWidth(TRAFFIC_CHART_BASE_WIDTH);
  const [draggingHour, setDraggingHour] = useState<string | null>(null);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(() => detectProfileInterval(profile.hourly));
  const [pendingInterval, setPendingInterval] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(100);
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);
  const onUpdatePointRef = useRef(onUpdatePoint);
  onUpdatePointRef.current = onUpdatePoint;
  const pendingDragRef = useRef<{ hour: string; val: number } | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const lastSentDragRef = useRef<string>('');
  const draggingHourRef = useRef<string | null>(null);
  draggingHourRef.current = draggingHour;

  useEffect(() => {
    setIntervalMinutes(detectProfileInterval(profile.hourly));
  }, [profile.name, profile.hourly]);

  useEffect(
    () => () => {
      if (dragFrameRef.current !== null) {
        cancelFrame(dragFrameRef.current);
      }
    },
    []
  );

  const width = Math.round((baseWidth * zoomScale) / 100);
  const height = TRAFFIC_CHART_HEIGHT;
  const { padLeft, padRight, padTop, padBottom } = TRAFFIC_CHART_PADDING;

  const { values, points, pathD, areaD, minVal, maxVal, chartWidth, chartHeight } = useMemo(
    () =>
      calculateProfileChartData(
        profile,
        width,
        height,
        { padLeft, padRight, padTop, padBottom },
        intervalMinutes
      ),
    [profile.hourly, profile.daily, width, height, padLeft, padRight, padTop, padBottom, intervalMinutes]
  );

  const yTicks = useMemo(
    () => buildTrafficYAxisTicks(minVal, maxVal, padTop, chartHeight),
    [minVal, maxVal, padTop, chartHeight]
  );

  let minuteIdx = 0;
  if (typeof currentMinuteIndex === 'number') {
    minuteIdx = currentMinuteIndex;
  } else if (typeof currentHourIndex === 'number') {
    minuteIdx = currentHourIndex * 60;
  }
  const activeMinutePt = useMemo(
    () => calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop),
    [points, minuteIdx, minVal, maxVal, chartHeight, padTop]
  );
  const handleKeyboardKeyDown = useTrafficChartKeyboard({ points, minuteIdx, minVal, maxVal, onUpdatePoint, onHoverChange: setHoverData });

  const handlePointerDown = useCallback((hour: string, e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);

    if (intervalMinutes < 60 && onUpdateProfile) {
      const { updatedHourly, modified } = hydrateMissingPoints(profile.hourly, points);
      if (modified) {
        onUpdateProfile({
          ...profile,
          hourly: updatedHourly,
        });
      }
    }

    setDraggingHour(hour);
  }, [intervalMinutes, onUpdateProfile, profile, points]);

  const handleIntervalChange = (newInterval: number) => {
    if (newInterval === intervalMinutes) return;
    if (newInterval > intervalMinutes) {
      setPendingInterval(newInterval);
      return;
    }

    setIntervalMinutes(newInterval);

    if (onUpdateProfile) {
      const { updatedHourly, modified } = hydrateSubHourlyPoints(profile.hourly, newInterval);
      if (modified) {
        onUpdateProfile({
          ...profile,
          hourly: updatedHourly,
        });
      }
    }
  };

  const handleConfirmResample = () => {
    if (pendingInterval === null) return;
    const resampled = resampleProfileToInterval(profile, pendingInterval);
    if (onUpdateProfile) {
      onUpdateProfile(resampled);
    }
    setIntervalMinutes(pendingInterval);
    setPendingInterval(null);
  };

  const handleGraphPointerMove = (e: React.PointerEvent<SVGRectElement>) => {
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
    if (!draggingHour) {
      setHoverData(data);
    }
  };

  const handleGraphPointerLeave = () => {
    if (!draggingHour) {
      setHoverData(null);
    }
  };

  const flushPendingDrag = () => {
    const pending = pendingDragRef.current;
    if (!pending) return;
    const key = `${pending.hour}:${pending.val}`;
    if (key === lastSentDragRef.current) return;
    lastSentDragRef.current = key;
    onUpdatePointRef.current(pending.hour, pending.val);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const activeHour = draggingHourRef.current;
    if (!activeHour || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    const clientY = e.clientY - rect.top;
    const finalVal = calculateYValueFromPointer(clientY, rect.height, height, padTop, chartHeight, minVal, maxVal);
    pendingDragRef.current = { hour: activeHour, val: finalVal };

    if (dragFrameRef.current === null) {
      flushPendingDrag();
      dragFrameRef.current = scheduleFrame(() => {
        dragFrameRef.current = null;
        flushPendingDrag();
      });
    }
  };

  const finishDrag = (e?: React.PointerEvent) => {
    if (dragFrameRef.current !== null) {
      cancelFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    flushPendingDrag();
    pendingDragRef.current = null;
    lastSentDragRef.current = '';
    if (draggingHour) {
      if (e) {
        (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
      }
      setDraggingHour(null);
    }
  };

  return (
    <div className={classNames(
      "p-5 rounded-xl border flex flex-col relative overflow-hidden animate-in fade-in duration-200",
      colorMode === 'dark' ? "bg-slate-950/80 border-slate-800" : "bg-slate-50 border-slate-200"
    )}>
      {/* Simplify Data Confirmation Warning Overlay */}
      <ResampleWarningOverlay
        pendingInterval={pendingInterval}
        onCancel={() => setPendingInterval(null)}
        onConfirm={handleConfirmResample}
      />

      {/* Title Header with In-Place Editable Name */}
      <InteractiveTrafficChartHeader
        name={profile.name}
        colorMode={colorMode}
        isDark={isDark}
        values={values}
        onUpdateName={onUpdateName}
      />

      {/* Interactive Controls Bar: Interval Resolution Dropdown & Horizontal Zoom Slider */}
      <ChartControlsBar
        intervalMinutes={intervalMinutes}
        onIntervalChange={handleIntervalChange}
        zoomScale={zoomScale}
        onZoomChange={(nextZoom) => applyAnchoredZoom(scrollContainerRef.current, nextZoom, setZoomScale)}
        isDark={isDark}
        colorMode={colorMode}
      />

      <p className={classNames("text-[11px] font-medium mb-2 px-1", isDark ? "text-slate-400" : "text-slate-600")}>
        💡 Drag data points vertically up/down on the Y-axis to dynamically modify traffic values.
      </p>

      {/* Scrollable Container for Horizontal Zooming */}
      <div ref={scrollContainerRef} className="w-full overflow-x-auto overflow-y-hidden pb-2 custom-scrollbar">
        <InteractiveTrafficChartSvg
          svgRef={svgRef}
          profileName={profile.name}
          width={width}
          height={height}
          zoomScale={zoomScale}
          colorMode={colorMode}
          padLeft={padLeft}
          padRight={padRight}
          padTop={padTop}
          chartWidth={chartWidth}
          chartHeight={chartHeight}
          yTicks={yTicks}
          areaD={areaD}
          pathD={pathD}
          points={points}
          minuteIdx={minuteIdx}
          activeMinutePt={activeMinutePt}
          hoverData={hoverData}
          draggingHour={draggingHour}
          isSimulating={isSimulating}
          isApplied={isApplied}
          isRed={isRed}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyboardKeyDown={handleKeyboardKeyDown}
          onGraphPointerMove={handleGraphPointerMove}
          onGraphPointerLeave={handleGraphPointerLeave}
          onPointPointerDown={handlePointerDown}
        />
      </div>
    </div>
  );
};
