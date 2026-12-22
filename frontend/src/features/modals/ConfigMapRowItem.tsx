import React from 'react';
import { HelpCircle, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { findActiveKeyInfo } from './configMapModalHelpers';

interface ConfigMapRowItemProps {
  readonly row: { id: string; key: string; value: string };
  readonly isDark: boolean;
  readonly onFocusOrChange: (target: HTMLElement, rowId: string, field: 'key' | 'value', value?: string) => void;
  readonly onRemove: (rowId: string) => void;
}

export const ConfigMapRowItem: React.FC<ConfigMapRowItemProps> = ({
  row,
  isDark,
  onFocusOrChange,
  onRemove,
}) => {
  const matchedKeyInfo = findActiveKeyInfo(row.key);

  return (
    <div
      className={classNames(
        "p-2 rounded-lg border space-y-2 transition-all",
        isDark ? "bg-slate-900/60 border-slate-800" : "bg-slate-100 border-slate-200"
      )}
    >
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <input
            id={`cm-key-input-${row.id}`}
            aria-label="Key"
            type="text"
            value={row.key}
            onFocus={(e) => onFocusOrChange(e.currentTarget, row.id, 'key')}
            onChange={(e) => onFocusOrChange(e.currentTarget, row.id, 'key', e.target.value)}
            placeholder="e.g. PORT, LOG_LEVEL"
            className={classNames(
              "w-full px-2.5 py-1.5 rounded border text-xs font-mono outline-none focus:ring-1 focus:ring-teal-500/50",
              isDark
                ? "bg-slate-950 border-slate-700 text-slate-200"
                : "bg-slate-50 border-slate-300 text-slate-800"
            )}
          />
        </div>

        <div className="flex-1">
          <input
            id={`cm-val-input-${row.id}`}
            aria-label="Value"
            type="text"
            value={row.value}
            onFocus={(e) => onFocusOrChange(e.currentTarget, row.id, 'value')}
            onChange={(e) => onFocusOrChange(e.currentTarget, row.id, 'value', e.target.value)}
            placeholder="e.g. 80, INFO, enabled"
            className={classNames(
              "w-full px-2.5 py-1.5 rounded border text-xs font-mono outline-none focus:ring-1 focus:ring-teal-500/50",
              isDark
                ? "bg-slate-950 border-slate-700 text-slate-100"
                : "bg-slate-50 border-slate-300 text-slate-900"
            )}
          />
        </div>

        <button
          type="button"
          onClick={() => onRemove(row.id)}
          className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer shrink-0"
          title="Remove row"
          aria-label="Remove row"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {matchedKeyInfo?.hint && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pl-1">
          <HelpCircle className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span>{matchedKeyInfo.hint}</span>
        </div>
      )}
    </div>
  );
};
