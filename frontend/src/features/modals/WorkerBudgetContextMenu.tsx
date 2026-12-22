import React from 'react';
import { X, Sun, Moon } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface WorkerBudgetContextMenuProps {
  readonly isDark: boolean;
  readonly menuRef: React.RefObject<HTMLDivElement | null>;
  readonly position: { readonly top: number; readonly left: number };
  readonly onToggleTheme: () => void;
  readonly onClose: () => void;
}

export const WorkerBudgetContextMenu: React.FC<WorkerBudgetContextMenuProps> = ({
  isDark,
  menuRef,
  position,
  onToggleTheme,
  onClose,
}) => (
  <div
    ref={menuRef}
    data-testid="worker-budget-context-menu"
    style={{ top: position.top, left: position.left }}
    className={classNames(
      "modal-context-menu",
      isDark
        ? "bg-slate-900/95 border-slate-700/80 text-slate-200 shadow-black/50"
        : "bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/50"
    )}
  >
    <button
      type="button"
      data-testid="worker-budget-menu-theme"
      onClick={onToggleTheme}
      className={classNames(
        "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors",
        isDark
          ? "hover:bg-slate-800 text-slate-200"
          : "hover:bg-slate-100 text-slate-700"
      )}
    >
      {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-600" />}
      <span>Change Theme</span>
    </button>

    <div className={classNames("my-1 border-t", isDark ? "border-slate-800" : "border-slate-100")} />

    <button
      type="button"
      data-testid="worker-budget-menu-close"
      onClick={onClose}
      className={classNames(
        "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors text-rose-400 hover:text-rose-300",
        isDark
          ? "hover:bg-slate-800"
          : "hover:bg-slate-100"
      )}
    >
      <X size={14} />
      <span>Close</span>
    </button>
  </div>
);
