import { classNames } from '@/lib/utils';
import { Link2, Pencil, Copy, Trash2 } from 'lucide-react';
import type { OverviewItem } from './attachedResourceOverviewHelpers';
import {
  ACCENTS,
  type ProfileAccent,
  type ProfileColorMode,
  type ProfileDetailColumn,
} from './recordedProfileListModel';

const ProfileRowActions: React.FC<{
  readonly accent: ProfileAccent;
  readonly onReuse: () => void;
  readonly onEdit: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}> = ({ accent, onReuse, onEdit, onDuplicate, onDelete }) => {
  const actionClass = classNames(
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

export const ProfileTableRow: React.FC<{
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
  const colBorderClass = colorMode === 'dark' ? 'border-r border-slate-700/70' : 'border-r border-slate-300';

  return (
    <tr
      key={`profile-row-${row.ownerNode.id}-${row.id}`}
      className={classNames(
        'group transition-colors',
        colorMode === 'dark' ? 'hover:bg-slate-900/60' : 'hover:bg-slate-50',
        isActive && (colorMode === 'dark' ? colors.activeRowDark : colors.activeRowLight)
      )}
    >
      <td className={classNames('py-2 px-3 align-top break-words whitespace-normal', colBorderClass)}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={classNames('font-mono font-bold break-words', colors.name)}>{row.name}</span>
          {isActive && (
            <span className={classNames('text-[9px] badge-chip uppercase shrink-0', colors.badge)}>Active</span>
          )}
        </div>
      </td>
      <td className={classNames('py-2 px-3 align-top break-words whitespace-normal', colBorderClass, colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
        {row.profileName || '—'}
      </td>
      <td className={classNames('py-2 px-3 align-top break-words whitespace-normal', colBorderClass)}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={classNames('break-words', colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
            {row.ownerNode.label}
          </span>
          <span className={classNames('text-[9px] badge-chip font-medium shrink-0', colors.badge)}>
            {row.ownerNode.type}
          </span>
        </div>
      </td>
      {detailColumns.map((column) => (
        <td key={column.key} className={classNames('py-2 px-3 align-top break-words whitespace-normal', colBorderClass)}>
          {column.render(row)}
        </td>
      ))}
      <td className={classNames(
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
