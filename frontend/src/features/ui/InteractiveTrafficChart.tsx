import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store/useFlowStore';
import {
  calculateYValueFromPointer,
  calculateMinutePoint,
  detectProfileInterval,
  resampleProfileToInterval,
  type InternetProfileItem,
} from './kubechart';
import { hydrateSubHourlyPoints, hydrateMissingPoints } from './profileChartHydration';
import { ChartControlsBar, ChartEditingHint, ResampleWarningOverlay } from './ProfileChartControls';
import {
  TRAFFIC_CHART_BASE_WIDTH,
  TRAFFIC_CHART_HEIGHT,
  TRAFFIC_CHART_PADDING,
} from './interactiveTrafficChartConfig';
import { InteractiveTrafficChartHeader } from './InteractiveTrafficChartHeader';
import { InteractiveTrafficChartSvg } from './InteractiveTrafficChartSvg';
import { useChartContainerWidth } from './useChartContainerWidth';
import { scheduleFrame, cancelFrame } from './trafficChartScheduling';
import { useTrafficChartKeyboard } from './useTrafficChartKeyboard';
import { applyAnchoredZoom } from './trafficChartZoomAnchor';
import { useProfileChartModel } from './useProfileChartModel';
import { resolveProfileMinuteIndex } from './useProfileChartInteraction';
import { useTrafficChartHover } from './useTrafficChartHover';
import { useTrafficChartEditingLock } from './useTrafficChartEditingLock';

export interface InteractiveTrafficChartProps {
  readonly profile: InternetProfileItem;
  readonly colorMode: string;
  readonly isApplied?: boolean;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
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
  currentTraffic,
  isRed,
  onUpdatePoint,
  onUpdateProfile,
  onUpdateName
}) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isPaused = useFlowStore((state) => state.isPaused);
  const isDark = colorMode === 'dark';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { containerRef: scrollContainerRef, width: baseWidth } = useChartContainerWidth(TRAFFIC_CHART_BASE_WIDTH);
  const [draggingHour, setDraggingHour] = useState<string | null>(null);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(() =>
    detectProfileInterval(profile.hourly || profile.daily || {})
  );
  const [pendingInterval, setPendingInterval] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(100);
  const onUpdatePointRef = useRef(onUpdatePoint);
  onUpdatePointRef.current = onUpdatePoint;
  const pendingDragRef = useRef<{ hour: string; val: number } | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const lastSentDragRef = useRef<string>('');
  const draggingHourRef = useRef<string | null>(null);
  draggingHourRef.current = draggingHour;

  useEffect(() => {
    setIntervalMinutes(detectProfileInterval(profile.hourly || profile.daily || {}));
  }, [profile.name, profile.hourly, profile.daily]);

  useEffect(
    () => () => {
      if (dragFrameRef.current !== null) {
        cancelFrame(dragFrameRef.current);
      }
    },
    []
  );

  useTrafficChartEditingLock({
    isSimulating,
    dragFrameRef,
    pendingDragRef,
    lastSentDragRef,
    draggingHourRef,
    setDraggingHour,
    setPendingInterval,
  });

  const width = Math.round((baseWidth * zoomScale) / 100);
  const height = TRAFFIC_CHART_HEIGHT;
  const { padLeft, padRight, padTop, padBottom } = TRAFFIC_CHART_PADDING;

  const { values, points, pathD, areaD, minVal, maxVal, chartWidth, chartHeight, yTicks } = useProfileChartModel({
    profile,
    width,
    height,
    padding: { padLeft, padRight, padTop, padBottom },
    intervalMinutes
  });

  const minuteIdx = resolveProfileMinuteIndex(currentMinuteIndex, currentHourIndex);
  const activeMinutePt = useMemo(
    () => calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop),
    [points, minuteIdx, minVal, maxVal, chartHeight, padTop]
  );
  const {
    hoverData,
    setHoverData,
    clearHover,
    handleGraphPointerMove,
    handleGraphPointerLeave,
  } = useTrafficChartHover({
    points,
    padLeft,
    chartWidth,
    draggingHourRef,
    isDragging: draggingHour !== null,
  });
  const handleKeyboardKeyDown = useTrafficChartKeyboard({ points, minuteIdx, minVal, maxVal, editingLocked: isSimulating, onUpdatePoint, onHoverChange: setHoverData });

  const handlePointerDown = useCallback((hour: string, e: React.PointerEvent) => {
    if (isSimulating) return;
    clearHover();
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
  }, [clearHover, intervalMinutes, isSimulating, onUpdateProfile, profile, points]);

  const handleIntervalChange = (newInterval: number) => {
    if (isSimulating || newInterval === intervalMinutes) return;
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
    if (isSimulating || pendingInterval === null) return;
    const resampled = resampleProfileToInterval(profile, pendingInterval);
    if (onUpdateProfile) {
      onUpdateProfile(resampled);
    }
    setIntervalMinutes(pendingInterval);
    setPendingInterval(null);
  };

  const flushPendingDrag = () => {
    if (isSimulating) return;
    const pending = pendingDragRef.current;
    if (!pending) return;
    const key = `${pending.hour}:${pending.val}`;
    if (key === lastSentDragRef.current) return;
    lastSentDragRef.current = key;
    onUpdatePointRef.current(pending.hour, pending.val);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const activeHour = draggingHourRef.current;
    if (isSimulating || !activeHour || !svgRef.current) return;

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
    if (!isSimulating) flushPendingDrag();
    pendingDragRef.current = null;
    lastSentDragRef.current = '';
    if (draggingHour) {
      if (e) {
        (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
      }
      setDraggingHour(null);
    }
  };
  const handleNameChange = useCallback((newName: string) => { if (!isSimulating) onUpdateName(newName); }, [isSimulating, onUpdateName]);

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
        actualTraffic={currentTraffic}
        isSimulating={isSimulating}
        isPaused={isPaused}
        isApplied={Boolean(isApplied)}
        editingLocked={isSimulating}
        currentMinuteIndex={minuteIdx}
        onUpdateName={handleNameChange}
      />

      {/* Interactive Controls Bar: Interval Resolution Dropdown & Horizontal Zoom Slider */}
      <ChartControlsBar
        intervalMinutes={intervalMinutes}
        onIntervalChange={handleIntervalChange}
        zoomScale={zoomScale}
        onZoomChange={(nextZoom) => applyAnchoredZoom(scrollContainerRef.current, nextZoom, setZoomScale)}
        isDark={isDark}
        colorMode={colorMode}
        editingLocked={isSimulating}
      />

      <ChartEditingHint isEditingLocked={isSimulating} isDark={isDark} />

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
          isPaused={isPaused}
          isApplied={isApplied}
          isRed={isRed}
          actualTraffic={currentTraffic}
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
