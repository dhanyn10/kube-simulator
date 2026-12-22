import React from 'react';
import { SlidersHorizontal, Check } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { type ResourceColumnVisibility } from './useResourceColumnVisibility';

export interface ResourceColumnDropdownProps {
  readonly isOpen: boolean;
  readonly onToggleOpen: () => void;
  readonly columns: ResourceColumnVisibility;
  readonly onToggleColumn: (key: keyof ResourceColumnVisibility) => void;
  readonly isDark: boolean;
  readonly dropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly prefix: string;
  readonly accentColor: 'teal' | 'rose';
}

export const ResourceColumnDropdown: React.FC<ResourceColumnDropdownProps> = ({
  isOpen,
  onToggleOpen,
  columns,
  onToggleColumn,
  isDark,
  dropdownRef,
  prefix,
  accentColor,
}) => (
  <div className="relative shrink-0" ref={dropdownRef}>
    <button
      type="button"
      data-testid={`${prefix}column-visibility-toggle-btn`}
      onClick={onToggleOpen}
      className={classNames(
        "flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border font-medium transition-colors cursor-pointer",
        isDark
          ? "border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200"
          : "border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
      )}
      title="Toggle Column Visibility"
      aria-label="Toggle Column Visibility"
    >
      <SlidersHorizontal
        size={13}
        className={accentColor === 'rose' ? "text-rose-400" : "text-teal-400"}
      />
      <span>Columns</span>
    </button>

    {isOpen && (
      <div
        data-testid={`${prefix}column-visibility-menu`}
        className={classNames(
          "absolute right-0 mt-1.5 w-40 rounded-lg shadow-xl border p-1 z-30 text-xs animate-in fade-in-50 zoom-in-95 duration-100",
          isDark
            ? "bg-slate-900 border-slate-700 text-slate-200 divide-slate-800"
            : "bg-white border-slate-200 text-slate-800 divide-slate-100"
        )}
      >
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={columns.profile}
          data-testid={`${prefix}column-toggle-profile`}
          onClick={() => onToggleColumn('profile')}
          className={classNames(
            "w-full px-2.5 py-1.5 flex items-center justify-between text-xs rounded transition-colors text-left cursor-pointer",
            isDark ? "hover:bg-slate-800 text-slate-200" : "hover:bg-slate-100 text-slate-700"
          )}
        >
          <span className="font-medium">Profile</span>
          <span className="w-4 h-4 flex items-center justify-center shrink-0">
            {columns.profile && (
              <Check
                size={14}
                className={classNames("stroke-[2.5]", accentColor === 'rose' ? "text-rose-400" : "text-teal-400")}
                data-testid={`${prefix}check-profile`}
              />
            )}
          </span>
        </button>

        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={columns.component}
          data-testid={`${prefix}column-toggle-component`}
          onClick={() => onToggleColumn('component')}
          className={classNames(
            "w-full px-2.5 py-1.5 flex items-center justify-between text-xs rounded transition-colors text-left cursor-pointer",
            isDark ? "hover:bg-slate-800 text-slate-200" : "hover:bg-slate-100 text-slate-700"
          )}
        >
          <span className="font-medium">Component</span>
          <span className="w-4 h-4 flex items-center justify-center shrink-0">
            {columns.component && (
              <Check
                size={14}
                className={classNames("stroke-[2.5]", accentColor === 'rose' ? "text-rose-400" : "text-teal-400")}
                data-testid={`${prefix}check-component`}
              />
            )}
          </span>
        </button>
      </div>
    )}
  </div>
);
