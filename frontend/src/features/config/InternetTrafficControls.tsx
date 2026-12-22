import { classNames } from '@/lib/utils';

interface TrafficRulerTick {
  readonly label: string;
  readonly val: number;
}

interface InternetTrafficControlsProps {
  readonly currentTraffic: number;
  readonly maxRange: number;
  readonly rulerTicks: ReadonlyArray<TrafficRulerTick>;
  readonly isDark: boolean;
  readonly onSliderChange: (newVal: number) => void;
}

export const InternetTrafficControls = ({
  currentTraffic,
  maxRange,
  rulerTicks,
  isDark,
  onSliderChange,
}: InternetTrafficControlsProps) => (
  <>
    <div className="flex justify-between items-center text-xs font-mono">
      <span className={classNames("text-[10px] uppercase font-bold", isDark ? "text-slate-400" : "text-slate-600")}>Requests / Duration</span>
      <div className="flex items-center gap-1">
        <input
          type="number"
          min="1"
          value={currentTraffic}
          onChange={(e) => onSliderChange(Number.parseInt(e.target.value, 10) || 1)}
          data-testid="traffic-numeric-input"
          className={classNames(
            "w-20 text-right rounded px-1.5 py-0.5 text-xs font-bold font-mono outline-none border transition-colors",
            isDark
              ? "bg-slate-900 border-slate-700 text-blue-400 focus:border-blue-500"
              : "bg-white border-slate-300 text-blue-600 focus:border-blue-500"
          )}
        />
        <span className={classNames("text-[9px] font-normal", isDark ? "text-slate-400" : "text-slate-500")}>req/min</span>
      </div>
    </div>

    <div className="relative pt-1 pb-5">
      <input
        type="range"
        min="1"
        max={maxRange}
        step={maxRange > 10000 ? 50 : 1}
        value={currentTraffic}
        onChange={(e) => onSliderChange(Number.parseInt(e.target.value, 10) || 1)}
        className={classNames(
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
            onClick={() => onSliderChange(tick.val)}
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
);
