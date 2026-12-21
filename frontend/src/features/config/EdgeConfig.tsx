import { useFlowStore } from '@/store';
import { Layers, Palette, CheckCircle2, AlertCircle } from 'lucide-react';
import { useEdgeConfigHandler } from './useEdgeConfig';
import { EdgeColorStyleCard } from './EdgeColorStyleCard';

interface EdgeConfigProps {
  selectedEdge: any;
}

/**
 * Edge configuration panel: shows connection styling controls (thickness, running/error
 * colors with reset), via `useEdgeConfigHandler(selectedEdge)` + palette pickers.
 *
 * @param props - `{ selectedEdge }`: the edge node being configured.
 * @returns Configuration UI for edge thickness/colors.
 */
export const EdgeConfig = ({ selectedEdge }: EdgeConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';

  const {
    edgeWidth,
    globalEdgeColor,
    globalEdgeErrorColor,
    updateEdgeData,
    handleRunningColorChange,
    handleErrorColorChange,
    resetRunningColor,
    resetErrorColor,
  } = useEdgeConfigHandler(selectedEdge);

  return (
    <div className="space-y-6">
      {/* Thickness */}
      <div className="space-y-2">
        <label className="text-[9px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
          <Layers size={10} /> Thickness
        </label>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min="1"
            max="12"
            step="1"
            value={edgeWidth}
            onChange={(e) => updateEdgeData({ width: Number.parseInt(e.target.value, 10) })}
            className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
          />
          <span className="text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 badge-chip border-slate-200 dark:border-slate-700">
            {edgeWidth}px
          </span>
        </div>
      </div>

      {/* Global Color Palette Sections */}
      <div className="space-y-4">
        <div className="flex flex-col gap-1">
          <label className="text-[9px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
            <Palette size={10} /> Connection Styles
          </label>
          <span className="text-[8px] text-slate-400 italic leading-tight">These colors apply to all connections in the diagram.</span>
        </div>

        <EdgeColorStyleCard
          icon={CheckCircle2}
          iconClassName="text-emerald-500"
          label="Normal / Running"
          color={globalEdgeColor}
          isDark={isDark}
          barClassName="h-full traffic-line"
          onReset={resetRunningColor}
          onSelectColor={handleRunningColorChange}
        />

        <EdgeColorStyleCard
          icon={AlertCircle}
          iconClassName="text-red-500"
          label="Error State"
          color={globalEdgeErrorColor}
          isDark={isDark}
          onReset={resetErrorColor}
          onSelectColor={handleErrorColorChange}
        />
      </div>
    </div>
  );
};
