import type { LucideIcon } from 'lucide-react';
import { classNames } from '@/lib/utils';

export interface ContextMenuItemProps {
  readonly icon: LucideIcon;
  readonly iconClassName?: string;
  readonly label: string;
  readonly shortcut?: string;
  readonly disabled?: boolean;
  readonly danger?: boolean;
  readonly colorMode: 'dark' | 'light';
  readonly onClick: () => void;
}

const getContextMenuItemClass = (colorMode: 'dark' | 'light', danger: boolean): string => {
  if (danger) {
    return "w-full px-3 py-2 text-xs flex items-center gap-3 transition-colors text-red-500 hover:bg-red-500 hover:text-white focus:bg-red-500 focus:text-white focus:outline-none disabled:opacity-30 disabled:pointer-events-none";
  }
  return classNames(
    "w-full px-3 py-2 text-xs flex items-center gap-3 transition-colors",
    "disabled:opacity-30 disabled:pointer-events-none",
    colorMode === 'dark'
      ? "hover:bg-blue-600 text-slate-300 hover:text-white focus:bg-blue-600 focus:text-white focus:outline-none"
      : "hover:bg-blue-50 text-slate-700 hover:text-blue-700 focus:bg-blue-50 focus:text-blue-700 focus:outline-none"
  );
};

/**
 * Single menu item row for the canvas context menu.
 */
export const ContextMenuItem = ({
  icon: Icon,
  iconClassName,
  label,
  shortcut,
  disabled,
  danger = false,
  colorMode,
  onClick,
}: ContextMenuItemProps) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    disabled={disabled}
    className={getContextMenuItemClass(colorMode, danger)}
  >
    <Icon size={14} className={iconClassName} />
    {shortcut ? (
      <div className="context-menu-row">
        <span className="font-medium">{label}</span>
        <span className={classNames("text-[10px] opacity-50", danger && "uppercase")}>{shortcut}</span>
      </div>
    ) : (
      <span className="font-medium">{label}</span>
    )}
  </button>
);
