
import { classNames } from '@/lib/utils';

interface ProgressBarSegment {
  value: number;
  color: string;
  title?: string;
  className?: string;
}

interface MultiProgressBarProps {
  segments: ProgressBarSegment[];
  height?: string;
  colorMode?: 'dark' | 'light';
  className?: string;
}

/** Clamps a segment value to a valid 0–100 percentage. */
const clampPercent = (value: number): number =>
  Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;

/**
 * Stacked multi-color progress bar for resource display (segments array).
 */
export const MultiProgressBar = ({
  segments,
  height = "h-2.5",
  colorMode = 'dark',
  className = ""
}: MultiProgressBarProps) => {
  return (
    <div className={classNames(
      "rounded-full overflow-hidden flex relative",
      height,
      colorMode === 'dark' ? "bg-slate-800" : "bg-slate-100",
      className
    )}>
      {segments.map((segment, idx) => (
        <div
          key={`${segment.title || 'segment'}-${idx}`}
          className={classNames("h-full transition-all duration-500", segment.color, segment.className)}
          style={{ width: `${clampPercent(segment.value)}%` }}
          title={segment.title}
        />
      ))}
    </div>
  );
};
