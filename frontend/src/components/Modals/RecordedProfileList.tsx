import React, { useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Search, Link2, Pencil, Copy, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OverviewItem } from '@/activities/modals/attachedResourceOverviewHelpers';

export type ProfileColorMode = 'dark' | 'light';
export type ProfileAccent = 'purple' | 'fuchsia';

/** One resource-specific table column rendered after the shared location columns. */
export interface ProfileDetailColumn {
  readonly key: string;
  readonly label: string;
  readonly render: (row: OverviewItem) => React.ReactNode;
}

interface RecordedProfileListProps {
  readonly colorMode: ProfileColorMode;
  readonly rows: OverviewItem[];
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly activeProfileId?: string;
  readonly accent: ProfileAccent;
  readonly icon: LucideIcon;
  readonly emptyText: string;
  readonly detailColumns: ProfileDetailColumn[];
  readonly onReuse: (row: OverviewItem) => void;
  readonly onEdit: (row: OverviewItem) => void;
  readonly onDuplicate: (row: OverviewItem) => void;
  readonly onDelete: (row: OverviewItem) => void;
}

const ACCENTS: Record<ProfileAccent, {
  name: string;
  badge: string;
  actionHover: string;
  activeRowDark: string;
  activeRowLight: string;
  focusBorder: string;
}> = {
  purple: {
    name: 'text-purple-400',
    badge: 'border-purple-500/30 text-purple-300',
    actionHover: 'hover:text-purple-300 hover:bg-purple-500/10',
    activeRowDark: 'bg-purple-500/5',
    activeRowLight: 'bg-purple-50/60',
    focusBorder: 'focus:border-purple-500',
  },
  fuchsia: {
    name: 'text-fuchsia-400',
    badge: 'border-fuchsia-500/30 text-fuchsia-300',
    actionHover: 'hover:text-fuchsia-300 hover:bg-fuchsia-500/10',
    activeRowDark: 'bg-fuchsia-500/5',
    activeRowLight: 'bg-fuchsia-50/60',
    focusBorder: 'focus:border-fuchsia-500',
  },
};

const matchesSearch = (row: OverviewItem, term: string): boolean =>
  row.name.toLowerCase().includes(term) ||
  (row.profileName ?? '').toLowerCase().includes(term) ||
  row.ownerNode.label.toLowerCase().includes(term) ||
  row.ownerNode.type.toLowerCase().includes(term);

const ProfileRowActions: React.FC<{
  readonly accent: ProfileAccent;
  readonly onReuse: () => void;
  readonly onEdit: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}> = ({ accent, onReuse, onEdit, onDuplicate, onDelete }) => {
  const actionClass = cn(
    'p-1.5 rounded-lg text-slate-400 transition-colors cursor-pointer',
    ACCENTS[accent].actionHover
  );

  return (
    <div className="flex items-center justify-end gap-1">
      <button type="button" onClick={onReuse} title="Reuse this recorded profile" className={actionClass}>
        <Link2 size={13} />
      </button>
      <button type="button" onClick={onEdit} title="Edit this recorded profile" className={actionClass}>
        <Pencil size={13} />
      </button>
      <button type="button" onClick={onDuplicate} title="Duplicate profile" className={actionClass}>
        <Copy size={13} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        title="Delete from recorded profiles"
        className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
};

const ProfileTableRow: React.FC<{
  readonly row: OverviewItem;
  readonly colorMode: ProfileColorMode;
  readonly accent: ProfileAccent;
  readonly isActive: boolean;
  readonly detailColumns: ProfileDetailColumn[];
  readonly onReuse: () => void;
  readonly onEdit: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}> = ({ row, colorMode, accent, isActive, detailColumns, onReuse, onEdit, onDuplicate, onDelete }) => {
  const colors = ACCENTS[accent];

  return (
    <tr
      key={`profile-row-${row.ownerNode.id}-${row.id}`}
      className={cn(
        'group transition-colors',
        colorMode === 'dark' ? 'hover:bg-slate-900/60' : 'hover:bg-slate-50',
        isActive && (colorMode === 'dark' ? colors.activeRowDark : colors.activeRowLight)
      )}
    >
      <td className="py-2 px-3">
        <div className="flex items-center gap-2">
          <span className={cn('font-mono font-bold truncate max-w-[140px]', colors.name)}>{row.name}</span>
          {isActive && (
            <span className={cn('text-[9px] badge-chip uppercase', colors.badge)}>Active</span>
          )}
        </div>
      </td>
      <td className={cn('py-2 px-3 max-w-[150px] truncate', colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
        {row.profileName || '—'}
      </td>
      <td className="py-2 px-3">
        <div className="flex items-center gap-1.5">
          <span className={cn('truncate max-w-[130px]', colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
            {row.ownerNode.label}
          </span>
          <span className={cn('text-[9px] badge-chip font-medium', colors.badge)}>
            {row.ownerNode.type}
          </span>
        </div>
      </td>
      {detailColumns.map((column) => (
        <td key={column.key} className="py-2 px-3 whitespace-nowrap">
          {column.render(row)}
        </td>
      ))}
      <td className={cn(
        'py-2 px-3 sticky right-0 z-10 border-l transition-colors',
        colorMode === 'dark'
          ? 'bg-slate-950 border-slate-800 group-hover:bg-slate-900'
          : 'bg-white border-slate-200 group-hover:bg-slate-50'
      )}>
        <ProfileRowActions
          accent={accent}
          onReuse={onReuse}
          onEdit={onEdit}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </td>
    </tr>
  );
};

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

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={14} className="search-input-icon" />
        <input
          type="text"
          placeholder="Search by profile, canvas, or target element..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className={cn(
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
          <Icon size={32} className={cn('mx-auto mb-2 opacity-30', colors.name)} />
          <p className="text-xs text-slate-400 font-medium">{emptyText}</p>
        </div>
      ) : (
        <div className="rounded-lg border max-h-[52vh] overflow-auto custom-scrollbar">
          <table className="w-full min-w-[820px] text-left border-collapse text-xs">
            <thead className={cn(
              'sticky top-0 z-10',
              colorMode === 'dark' ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'
            )}>
              <tr>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Profile</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Canvas Location</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Target Element</th>
                {detailColumns.map((column) => (
                  <th key={column.key} className="py-2 px-3 font-semibold whitespace-nowrap">
                    {column.label}
                  </th>
                ))}
                <th className={cn(
                  'py-2 px-3 font-semibold text-right whitespace-nowrap sticky right-0 z-20 border-l',
                  colorMode === 'dark'
                    ? 'bg-slate-900 border-slate-800'
                    : 'bg-slate-100 border-slate-200'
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
