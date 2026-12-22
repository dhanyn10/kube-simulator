import type { LucideIcon } from 'lucide-react';
import { RefreshCcw } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { ColorPalette } from '@/features/ui/ColorPalette';
import { formatColorName } from './useEdgeConfig';

export interface EdgeColorStyleCardProps {
  readonly icon: LucideIcon;
  readonly iconClassName: string;
  readonly label: string;
  readonly color: string;
  readonly isDark: boolean;
  readonly barClassName?: string;
  readonly onReset: () => void;
  readonly onSelectColor: (color: string) => void;
}

/**
 * Card showing an edge color swatch + preview bar + palette picker, with reset button.
 */
export const EdgeColorStyleCard = ({
  icon: Icon,
  iconClassName,
  label,
  color,
  isDark,
  barClassName = 'h-full',
  onReset,
  onSelectColor,
}: EdgeColorStyleCardProps) => (
  <div className={classNames(
    "p-3 rounded-lg border space-y-3 transition-colors",
    isDark
      ? "bg-slate-800/40 border-slate-700/50"
      : "bg-slate-50/50 border-slate-200"
  )}>
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Icon size={12} className={iconClassName} />
        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">{label}</span>
      </div>
      <button
        type="button"
        onClick={onReset}
        className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors text-slate-400 hover:text-slate-600"
        title="Reset to default"
      >
        <RefreshCcw size={10} />
      </button>
    </div>

    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <div
          className="w-8 h-8 rounded border border-slate-300 dark:border-slate-700 shadow-sm"
          style={{ backgroundColor: color }}
        />
        <div className="flex-1 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={barClassName}
              style={{
                backgroundColor: color,
                width: '100%',
              }}
            />
          </div>
          <span className="text-[10px] font-mono text-slate-400 uppercase tracking-tight">{formatColorName(color)}</span>
        </div>
      </div>
      <ColorPalette selectedColor={color} onSelect={onSelectColor} className="mt-2" />
    </div>
  </div>
);
