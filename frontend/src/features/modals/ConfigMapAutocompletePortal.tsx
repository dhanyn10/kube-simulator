import React from 'react';
import { createPortal } from 'react-dom';
import { TerminalSquare } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface AutocompleteOptionItemProps {
  readonly testId: string;
  readonly primaryText: string;
  readonly secondaryText?: string;
  readonly badgeText?: string;
  readonly isDark: boolean;
  readonly index: number;
  readonly onHover?: () => void;
  readonly onSelect: () => void;
}

const AutocompleteOptionItem: React.FC<AutocompleteOptionItemProps> = ({
  testId,
  primaryText,
  secondaryText,
  badgeText,
  isDark,
  index,
  onHover,
  onSelect,
}) => (
  <button
    type="button"
    data-testid={testId}
    data-item-index={index}
    onMouseEnter={onHover}
    onMouseDown={(event) => {
      event.preventDefault();
      onSelect();
    }}
    className={classNames(
      "w-full px-3 py-1.5 flex items-center justify-between text-left transition-colors cursor-pointer",
      isDark ? "hover:bg-slate-800/80 text-slate-200" : "hover:bg-blue-50 text-slate-800"
    )}
  >
    <div className="flex items-center gap-2 overflow-hidden">
      <TerminalSquare size={12} className="text-teal-400 shrink-0" />
      <span className="font-semibold text-[11px]">{primaryText}</span>
    </div>
    {badgeText && (
      <span className={classNames(
        "text-[8px] uppercase px-1 py-0.5 rounded font-bold tracking-wider",
        isDark ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-500"
      )}>
        {badgeText}
      </span>
    )}
    {secondaryText && (
      <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
        {secondaryText}
      </span>
    )}
  </button>
);

interface ConfigMapAutocompletePortalProps {
  readonly activeDropdown: { rowId: string; field: 'key' | 'value' } | null;
  readonly dropdownPos: { top: number; left: number; width: number } | null;
  readonly activeRowId: string | null;
  readonly isDark: boolean;
  readonly filteredKeys: Array<{ key: string; description?: string }>;
  readonly filteredValues: readonly { value: string; description?: string }[];
  readonly portalContainerRef: React.RefObject<HTMLDivElement | null>;
  readonly setPortalSelectedIndex: (index: number) => void;
  readonly onSelectKey: (key: string) => void;
  readonly onSelectValue: (val: string) => void;
}

export const ConfigMapAutocompletePortal: React.FC<ConfigMapAutocompletePortalProps> = ({
  activeDropdown,
  dropdownPos,
  activeRowId,
  isDark,
  filteredKeys,
  filteredValues,
  portalContainerRef,
  setPortalSelectedIndex,
  onSelectKey,
  onSelectValue,
}) => {
  if (!activeDropdown || !dropdownPos || !activeRowId || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={portalContainerRef}
      id="configmap-autocomplete-portal"
      data-testid="configmap-autocomplete-portal"
      style={{
        position: 'fixed',
        top: `${dropdownPos.top}px`,
        left: `${dropdownPos.left}px`,
        width: `${dropdownPos.width}px`,
        zIndex: 9999,
      }}
      className={classNames(
        "max-h-48 overflow-y-auto rounded-md shadow-2xl border font-mono text-[11px] divide-y custom-scrollbar animate-in fade-in-50 duration-100",
        isDark
          ? "bg-slate-900 border-slate-700 text-slate-200 divide-slate-800"
          : "bg-white border-slate-200 text-slate-800 divide-slate-100"
      )}
    >
      {activeDropdown.field === 'key' && filteredKeys.map((item, index) => (
        <AutocompleteOptionItem
          key={`portal-key-${item.key}`}
          testId={`key-option-${item.key}`}
          primaryText={item.key}
          badgeText="KEY"
          isDark={isDark}
          index={index}
          onHover={() => setPortalSelectedIndex(index)}
          onSelect={() => onSelectKey(item.key)}
        />
      ))}

      {activeDropdown.field === 'value' && filteredValues.map((opt, index) => (
        <AutocompleteOptionItem
          key={`portal-val-${opt.value}`}
          testId={`val-option-${opt.value}`}
          primaryText={opt.value}
          secondaryText={opt.description}
          isDark={isDark}
          index={index}
          onHover={() => setPortalSelectedIndex(index)}
          onSelect={() => onSelectValue(opt.value)}
        />
      ))}
    </div>,
    document.body
  );
};
