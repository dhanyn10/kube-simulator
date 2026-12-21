import { useMemo, useState } from 'react';
import { Network, Sparkles, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { InternetProfileModal } from '@/features/modals/InternetProfileModal';
import { calculateMinutePoint, calculateMinuteIndexFromX, calculateProfileHoverData, computeChartLayout, detectProfileInterval, ProfileHoverData } from '@/features/modals';
import { useFlowStore } from '@/store/useFlowStore';
import { isDetachedRightWindow, useSidebarSync } from '@/features/layout';
import {
  calculateMaxTrafficRange,
  generateTrafficRulerTicks,
  isInternetConnectionRed
} from './internetConfigHelpers';

interface InternetConfigProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly toggleVisibility: (field: string) => void;
}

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

const ReadOnlyProfileChart = ({
  profile,
  currentHourIndex,
  currentMinuteIndex,
  isRed,
  onSeekMinute
}: {
  readonly profile: any;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed?: boolean;
  readonly onSeekMinute?: (targetMinute: number) => void;
}) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const [hoverData, setHoverData] = useState<ProfileHoverData | null>(null);

  const width = 240;
  const height = 80;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 8;
  const padBottom = 8;

  const intervalMinutes = detectProfileInterval(profile.hourly);

  const { points, values, pathD, areaD, minVal, maxVal, chartWidth, chartHeight } = computeChartLayout(profile, {
    width,
    height,
    padding: { padLeft, padRight, padTop, padBottom },
    intervalMinutes
  });

  let minuteIdx = 0;
  if (typeof currentMinuteIndex === 'number') {
    minuteIdx = currentMinuteIndex;
  } else if (typeof currentHourIndex === 'number') {
    minuteIdx = currentHourIndex * 60;
  }
  const currentPt = calculateMinutePoint(points, minuteIdx, minVal, maxVal, chartHeight, padTop);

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
    const minIdx = calculateMinuteIndexFromX(mouseX, rectWidth, width, padLeft, padRight, chartWidth);
    onSeekMinute?.(minIdx);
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
      <>Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{Math.min(...values).toLocaleString()}</strong></>
    );
  }

  return (
    <div
      className={cn(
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
          <span className={cn(
            "text-[10px] font-mono font-extrabold flex items-center gap-1 badge-chip",
            isDark
              ? "text-emerald-400 bg-emerald-950/60 border-emerald-500/30"
              : "text-emerald-700 bg-emerald-50 border-emerald-300"
          )}>
            <span className={cn("w-1.5 h-1.5 rounded-full animate-pulse", isDark ? "bg-emerald-400" : "bg-emerald-600")} />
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
            <linearGradient id="sidebarChartGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={areaD} fill="url(#sidebarChartGrad)" />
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
              <line x1={hoverData.x} y1={padTop} x2={hoverData.x} y2={padTop + chartHeight} stroke={getHoverDotStroke(hoverData.minuteIndex === minuteIdx, isRed)} strokeDasharray="2 2" strokeWidth="1" />
              <circle
                cx={hoverData.x}
                cy={hoverData.y}
                r="5"
                className={getHoverDotClass(hoverData.minuteIndex === minuteIdx, isRed)}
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
            className="fill-transparent cursor-pointer pointer-events-auto"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={handleClick}
          />
        </svg>
      </div>

      <div className={cn("flex justify-between items-center text-[9px] font-mono pt-0.5 border-t", isDark ? "border-slate-800 text-slate-400" : "border-blue-200/60 text-slate-600")}>
        <span>{trafficStatsContent}</span>
        <span>Peak: <strong className="text-blue-500">{Math.max(...values).toLocaleString()}</strong></span>
      </div>
    </div>
  );
};

/**
 * Config panel for the Internet card: traffic settings, profile selection, and actions
 * (e.g. "Explore More" → InternetProfileModal in the main window).
 *
 * @param props - `InternetConfigProps` (selectedNode, performUpdate, toggleVisibility).
 * @returns Internet config JSX.
 */
export const InternetConfig = ({ selectedNode, performUpdate, toggleVisibility }: InternetConfigProps) => {
  const data = selectedNode.data;
  const currentTraffic = Math.max(1, data.traffic || 1);
  const activeProfile = data.connectionProfile;
  const currentHourIndex = data.currentHourIndex;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isDetached = isDetachedRightWindow();
  const { broadcastModalRequest } = useSidebarSync();

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';

  // Determine if internet connection is disconnected / has error / missing outgoing edge
  const isRed = useMemo(() => {
    return isInternetConnectionRed(selectedNode.id, edges, nodes, activeSimulationEdges);
  }, [selectedNode.id, edges, nodes, activeSimulationEdges]);

  // Calculate dynamic maxRange based on current traffic
  const maxRange = useMemo(() => {
    return calculateMaxTrafficRange(currentTraffic);
  }, [currentTraffic]);

  const handleSliderChange = (newVal: number) => {
    const val = Math.max(1, newVal);
    performUpdate({ traffic: val });
  };

  // In detached mode, "Explore More" should open the Internet Profile modal in
  // the main window, where the Internet node lives and other modals already do.
  const handleExploreMore = () => {
    if (isDetached) {
      broadcastModalRequest('INTERNET_PROFILE_MODAL', selectedNode.id);
    } else {
      setIsModalOpen(true);
    }
  };

  const rulerTicks = useMemo(() => {
    return generateTrafficRulerTicks(maxRange);
  }, [maxRange]);

  return (
    <div className="space-y-4">
      {/* Small floating right-aligned Explore More button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleExploreMore}
          className="py-1 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Sparkles size={12} />
          <span>Explore More</span>
        </button>
      </div>

      {/* Data Traffic Section */}
      <ConfigSection
        title="Data Traffic"
        icon={Network}
        isVisible={data.displaySettings?.traffic}
        onToggle={() => toggleVisibility('traffic')}
      >
        <div className="px-1 py-2 space-y-2">
          {activeProfile ? (
            <ReadOnlyProfileChart
              profile={activeProfile}
              currentHourIndex={currentHourIndex}
              currentMinuteIndex={data.currentMinuteIndex}
              isRed={isRed}
              onSeekMinute={(targetMinute) => {
                const hourIdx = Math.floor(targetMinute / 60);
                performUpdate({
                  currentMinuteIndex: targetMinute,
                  currentHourIndex: hourIdx
                });
              }}
            />
          ) : (
            <>
              <div className="flex justify-between items-center text-xs font-mono">
                <span className={cn("text-[10px] uppercase font-bold", isDark ? "text-slate-400" : "text-slate-600")}>Requests / Duration</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    value={currentTraffic}
                    onChange={(e) => handleSliderChange(Number.parseInt(e.target.value, 10) || 1)}
                    data-testid="traffic-numeric-input"
                    className={cn(
                      "w-20 text-right rounded px-1.5 py-0.5 text-xs font-bold font-mono outline-none border transition-colors",
                      isDark
                        ? "bg-slate-900 border-slate-700 text-blue-400 focus:border-blue-500"
                        : "bg-white border-slate-300 text-blue-600 focus:border-blue-500"
                    )}
                  />
                  <span className={cn("text-[9px] font-normal", isDark ? "text-slate-400" : "text-slate-500")}>req/min</span>
                </div>
              </div>

              <div className="relative pt-1 pb-5">
                <input
                  type="range"
                  min="1"
                  max={maxRange}
                  step={maxRange > 10000 ? 50 : 1}
                  value={currentTraffic}
                  onChange={(e) => handleSliderChange(Number.parseInt(e.target.value, 10) || 1)}
                  className={cn(
                    "w-full h-2 rounded appearance-none cursor-pointer custom-traffic-slider outline-none",
                    isDark ? "bg-slate-800" : "bg-slate-200"
                  )}
                />

                {/* Interactive 4-part ruler scale with track padding offset matching 20px thumb center */}
                <div className="relative w-full text-[8px] font-mono text-slate-500 h-6 mt-1 px-2.5">
                  {rulerTicks.map((tick, idx) => (
                    <button
                      type="button"
                      key={`tick-${tick.label}-${idx}`}
                      onClick={() => handleSliderChange(tick.val)}
                      data-testid={`ruler-tick-${tick.val}`}
                      title={`Set traffic to ${tick.val.toLocaleString()}`}
                      style={{ left: `calc(10px + (100% - 20px) * ${idx / 4})`, transform: 'translateX(-50%)' }}
                      className="absolute top-0 flex flex-col items-center gap-0.5 hover:text-blue-400 transition-colors group focus:outline-none"
                    >
                      <div className="w-0.5 h-2 bg-slate-600 rounded-full group-hover:bg-blue-400" />
                      <span className="font-bold tracking-tighter whitespace-nowrap">{tick.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <style>{`
                .custom-traffic-slider::-webkit-slider-thumb {
                  -webkit-appearance: none;
                  appearance: none;
                  width: 20px;
                  height: 28px;
                  background-color: #3b82f6;
                  clip-path: polygon(0% 0%, 100% 0%, 100% 70%, 50% 100%, 0% 70%);
                  cursor: pointer;
                  transition: background-color 0.15s ease;
                  margin-top: -10px;
                }
                .custom-traffic-slider::-webkit-slider-thumb:hover {
                  background-color: #60a5fa;
                }
                .custom-traffic-slider::-moz-range-thumb {
                  width: 20px;
                  height: 28px;
                  background-color: #3b82f6;
                  border: none;
                  clip-path: polygon(0% 0%, 100% 0%, 100% 70%, 50% 100%, 0% 70%);
                  cursor: pointer;
                  transition: background-color 0.15s ease;
                }
                .custom-traffic-slider::-moz-range-thumb:hover {
                  background-color: #60a5fa;
                }
              `}</style>
            </>
          )}
        </div>
      </ConfigSection>

      {/* Modal for Internet Connection Profiles */}
      <InternetProfileModal
        isOpen={!isDetached && isModalOpen}
        onClose={() => setIsModalOpen(false)}
        selectedNode={selectedNode}
        performUpdate={performUpdate}
      />
    </div>
  );
};
