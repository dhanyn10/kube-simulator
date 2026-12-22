import { useMemo, useState, useCallback, useEffect } from 'react';
import { Search } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { OverviewItem } from './attachedResourceOverviewHelpers';
import {
  ACCENTS,
  matchesSearch,
  type RecordedProfileListProps,
} from './recordedProfileListModel';
import { ProfileTableRow } from './RecordedProfileListRow';

export type { ProfileColorMode, ProfileAccent, ProfileDetailColumn } from './recordedProfileListModel';

/**
 * Shared searchable table for recorded reusable profiles (HPA, Resource Limit, ...).
 * Renders shared Profile / Canvas Location / Target Element columns plus resource-specific ones.
 */
export const RecordedProfileList: React.FC<RecordedProfileListProps> = ({
  colorMode,
  rows,
  search,
  onSearchChange,
  activeProfileId,
  accent,
  icon: Icon,
  emptyText,
  detailColumns,
  onReuse,
  onEdit,
  onDuplicate,
  onDelete,
}) => {
  const searchTerm = search.trim().toLowerCase();
  const filteredRows = useMemo(
    () => (searchTerm ? rows.filter((row) => matchesSearch(row, searchTerm)) : rows),
    [rows, searchTerm]
  );
  const colors = ACCENTS[accent];

  const [colWidths, setColWidths] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {
      profile: 160,
      canvasLocation: 150,
      targetElement: 160,
    };
    for (const col of detailColumns) {
      initial[col.key] = 130;
    }
    return initial;
  });

  useEffect(() => {
    setColWidths((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const col of detailColumns) {
        if (next[col.key] === undefined) {
          next[col.key] = 130;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [detailColumns]);

  const startResize = useCallback((colKey: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    // Every rendered separator's key is seeded in state (base columns) or added
    // by the effect when detailColumns change, so the width is always present.
    const startWidth = colWidths[colKey];

    const onMouseMove = (moveEvent: MouseEvent) => {
      const nextWidth = Math.max(60, startWidth + (moveEvent.clientX - startX));
      setColWidths((prev) => ({ ...prev, [colKey]: nextWidth }));
    };

    const onMouseUp = () => {
      globalThis.removeEventListener('mousemove', onMouseMove);
      globalThis.removeEventListener('mouseup', onMouseUp);
    };

    globalThis.addEventListener('mousemove', onMouseMove);
    globalThis.addEventListener('mouseup', onMouseUp);
  }, [colWidths]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={14} className="search-input-icon" />
        <input
          type="text"
          placeholder="Search by profile, canvas, or target element..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className={classNames(
            'w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border outline-none transition-colors',
            colorMode === 'dark'
              ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500'
              : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400',
            colors.focusBorder
          )}
        />
      </div>

      {filteredRows.length === 0 ? (
        <div className="text-center py-10 px-4">
          <Icon size={32} className={classNames('mx-auto mb-2 opacity-30', colors.name)} />
          <p className="text-xs text-slate-400 font-medium">{emptyText}</p>
        </div>
      ) : (
        <div className="rounded-lg border max-h-[52vh] overflow-auto custom-scrollbar">
          <table className="w-full table-fixed text-left border-separate border-spacing-0 text-xs">
            <colgroup>
              <col style={{ width: colWidths.profile }} />
              <col style={{ width: colWidths.canvasLocation }} />
              <col style={{ width: colWidths.targetElement }} />
              {detailColumns.map((column) => (
                <col key={`col-${column.key}`} style={{ width: colWidths[column.key] ?? 130 }} />
              ))}
              <col style={{ width: 124 }} />
            </colgroup>
            <thead className={classNames(
              'sticky top-0 z-10',
              colorMode === 'dark' ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'
            )}>
              <tr>
                <th className={classNames('relative py-2 px-3 font-semibold select-none border-r border-b', colorMode === 'dark' ? 'border-slate-700' : 'border-slate-300')}>
                  <span>Profile</span>
                  <button
                    type="button"
                    aria-label="Resize Profile column"
                    onMouseDown={(e) => startResize('profile', e)}
                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 border-0 bg-transparent p-0"
                  />
                </th>
                <th className={classNames('relative py-2 px-3 font-semibold select-none border-r border-b', colorMode === 'dark' ? 'border-slate-700' : 'border-slate-300')}>
                  <span>Canvas Location</span>
                  <button
                    type="button"
                    aria-label="Resize Canvas Location column"
                    onMouseDown={(e) => startResize('canvasLocation', e)}
                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 border-0 bg-transparent p-0"
                  />
                </th>
                <th className={classNames('relative py-2 px-3 font-semibold select-none border-r border-b', colorMode === 'dark' ? 'border-slate-700' : 'border-slate-300')}>
                  <span>Target Element</span>
                  <button
                    type="button"
                    aria-label="Resize Target Element column"
                    onMouseDown={(e) => startResize('targetElement', e)}
                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 border-0 bg-transparent p-0"
                  />
                </th>
                {detailColumns.map((column) => (
                  <th key={column.key} className={classNames('relative py-2 px-3 font-semibold select-none border-r border-b', colorMode === 'dark' ? 'border-slate-700' : 'border-slate-300')}>
                    <span>{column.label}</span>
                    <button
                      type="button"
                      aria-label={`Resize ${column.label} column`}
                      onMouseDown={(e) => startResize(column.key, e)}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 border-0 bg-transparent p-0"
                    />
                  </th>
                ))}
                <th className={classNames(
                  'py-2 px-3 font-semibold text-right whitespace-nowrap sticky right-0 z-20 border-l border-b',
                  colorMode === 'dark'
                    ? 'bg-slate-900 border-slate-700'
                    : 'bg-slate-100 border-slate-300'
                )}>Actions</th>
              </tr>
            </thead>
            <tbody className={colorMode === 'dark' ? 'divide-y divide-slate-800/60' : 'divide-y divide-slate-200'}>
              {filteredRows.map((row: OverviewItem) => (
                <ProfileTableRow
                  key={`profile-row-${row.ownerNode.id}-${row.id}`}
                  row={row}
                  colorMode={colorMode}
                  accent={accent}
                  isActive={row.id === activeProfileId}
                  detailColumns={detailColumns}
                  onReuse={() => onReuse(row)}
                  onEdit={() => onEdit(row)}
                  onDuplicate={() => onDuplicate(row)}
                  onDelete={() => onDelete(row)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
