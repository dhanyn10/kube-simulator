import { memo } from 'react';
import { cn } from '@/lib/utils';
import type { CommandDecoration } from '@/activities/terminal/useCommandDecorations';

/** Props for the terminal command overview ruler. */
export interface CommandOverviewRulerProps {
  /** Command markers with their relative scroll positions. */
  decorations: CommandDecoration[];
  /** Scrolls the activity log to the selected command. */
  onSelect: (lineIndex: number) => void;
  /** Active terminal theme. */
  colorMode: 'dark' | 'light';
}

/** Resolves the ruler tick colour class without nesting conditional expressions. */
const getTickClass = (isFailure: boolean, isDark: boolean): string => {
  if (isFailure) return 'bg-rose-500 hover:bg-rose-400';
  if (isDark) return 'bg-emerald-500 hover:bg-emerald-400';
  return 'bg-blue-500 hover:bg-blue-600';
};

/**
 * Renders command status ticks over the terminal scrollbar, mirroring VS Code's
 * overview ruler. Successful commands use a cool/success colour; failed
 * commands are red. Clicking a tick jumps to the corresponding command line.
 */
export const CommandOverviewRuler = memo(({
  decorations,
  onSelect,
  colorMode,
}: CommandOverviewRulerProps) => (
  <div
    data-testid="command-overview-ruler"
    className="pointer-events-none absolute right-0 top-0 bottom-0 z-20 w-2"
  >
    {decorations.map((decoration) => {
      const isFailure = decoration.status === 'failure';
      const label = isFailure
        ? 'Command failed (non-zero exit code)'
        : 'Command succeeded (exit code 0)';
      const tickClass = getTickClass(isFailure, colorMode === 'dark');
      return (
        <button
          key={`ruler-${decoration.lineIndex}-${decoration.status}`}
          type="button"
          data-testid={`command-ruler-${decoration.lineIndex}`}
          onClick={() => onSelect(decoration.lineIndex)}
          title={label}
          aria-label={label}
          style={{ top: `${decoration.topPercent}%` }}
          className={cn(
            'pointer-events-auto absolute right-0.5 h-1 w-1.5 -translate-y-1/2 rounded-sm transition-all hover:h-1.5 hover:w-2.5',
            tickClass
          )}
        />
      );
    })}
  </div>
));
CommandOverviewRuler.displayName = 'CommandOverviewRuler';
