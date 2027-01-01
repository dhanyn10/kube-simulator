import { CSSProperties, memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { classNames } from '@/lib/utils';

interface NodeHandlesProps {
  color?: string;
  className?: string;
  bottomSourceClassName?: string;
  rightSourceClassName?: string;
}

/** Static accent palette so Tailwind never has to detect runtime-built class names. */
const HANDLE_ACCENT_COLORS: Record<string, string> = {
  blue: '#3b82f6',
  cyan: '#06b6d4',
  violet: '#8b5cf6',
  amber: '#f59e0b',
  rose: '#f43f5e',
  teal: '#14b8a6',
  orange: '#f97316',
  fuchsia: '#d946ef',
  emerald: '#10b981',
  purple: '#a855f7',
  indigo: '#6366f1',
};

const DEFAULT_HANDLE_ACCENT = HANDLE_ACCENT_COLORS.blue;

const getHandleAccent = (color?: string): string =>
  (color && HANDLE_ACCENT_COLORS[color]) || DEFAULT_HANDLE_ACCENT;

const buildHandleStyle = (
  positionStyle: CSSProperties,
  accentColor: string
): CSSProperties => ({
  ...positionStyle,
  '--node-accent': accentColor,
} as CSSProperties);

/**
 * Standardized 8-way connection handles for canvas resource cards.
 * Ensures connection edges snap precisely to the exact horizontal and vertical midpoints
 * of each card's boundary across all orthogonal directions (top, bottom, left, right).
 */
export const NodeHandles = memo(({
  color = 'blue',
  className,
  bottomSourceClassName,
  rightSourceClassName,
}: NodeHandlesProps) => {
  const accentColor = getHandleAccent(color);
  const accentClass = '!bg-[var(--node-accent)]';
  const topStyle = buildHandleStyle({ left: '50%', top: 0, transform: 'translate(-50%, -50%)' }, accentColor);
  const bottomStyle = buildHandleStyle({ left: '50%', bottom: 0, transform: 'translate(-50%, 50%)' }, accentColor);
  const leftStyle = buildHandleStyle({ top: '50%', left: 0, transform: 'translate(-50%, -50%)' }, accentColor);
  const rightStyle = buildHandleStyle({ top: '50%', right: 0, transform: 'translate(50%, -50%)' }, accentColor);

  return (
    <>
      {/* Top handles: exact horizontal center (50%), top edge */}
      <Handle
        type="target"
        position={Position.Top}
        id="top-t"
        style={topStyle}
        className={classNames("node-handle-dot", accentClass, className)}
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top-s"
        style={topStyle}
        className={classNames("node-handle-dot-hidden", accentClass, className)}
      />

      {/* Bottom handles: exact horizontal center (50%), bottom edge */}
      <Handle
        type="target"
        position={Position.Bottom}
        id="bottom-t"
        style={bottomStyle}
        className={classNames("node-handle-dot-hidden", accentClass, className)}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom-s"
        style={bottomStyle}
        className={classNames("node-handle-dot", accentClass, bottomSourceClassName, className)}
      />

      {/* Left handles: exact vertical center (50%), left edge */}
      <Handle
        type="target"
        position={Position.Left}
        id="left-t"
        style={leftStyle}
        className={classNames("node-handle-dot", accentClass, className)}
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left-s"
        style={leftStyle}
        className={classNames("node-handle-dot-hidden", accentClass, className)}
      />

      {/* Right handles: exact vertical center (50%), right edge */}
      <Handle
        type="target"
        position={Position.Right}
        id="right-t"
        style={rightStyle}
        className={classNames("node-handle-dot-hidden", accentClass, className)}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-s"
        style={rightStyle}
        className={classNames("node-handle-dot", accentClass, rightSourceClassName, className)}
      />
    </>
  );
});

NodeHandles.displayName = 'NodeHandles';
