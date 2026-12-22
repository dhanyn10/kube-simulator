import React from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { getCurrentSessionAutosaveKey } from '@/store/useFlowStore';
import { type ResourceColumnVisibility } from './useResourceColumnVisibility';

export const ResourceTableHeader: React.FC<{
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly columns: ResourceColumnVisibility;
  readonly isDark: boolean;
}> = ({ resourceType, columns, isDark }) => (
  <thead
    className={classNames(
      "sticky top-0 text-[10px] uppercase font-bold tracking-wider select-none z-10 border-b",
      isDark
        ? "bg-slate-900 text-slate-400 border-slate-800"
        : "bg-slate-100 text-slate-500 border-slate-200"
    )}
  >
    <tr>
      <th className="py-2.5 px-3">{resourceType} Name</th>
      {columns.profile && <th className="py-2.5 px-3">Profile</th>}
      {columns.component && <th className="py-2.5 px-3">Component</th>}
      <th className="py-2.5 px-3 text-right">Actions</th>
    </tr>
  </thead>
);

function getProfileBadgeStyle(isRose: boolean, isDark: boolean): string {
  if (isRose) {
    return isDark
      ? "bg-rose-500/10 text-rose-300 border-rose-500/30"
      : "bg-rose-50 text-rose-700 border-rose-200";
  }
  return isDark
    ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/30"
    : "bg-indigo-50 text-indigo-700 border-indigo-200";
}

const ResourceProfileCell: React.FC<{
  readonly item: OverviewItem;
  readonly isDark: boolean;
  readonly profileText: string;
  readonly rowPrefix: string;
  readonly accentColor: 'teal' | 'rose';
  readonly onSelectProfile?: (profileName: string) => void;
}> = ({ item, isDark, profileText, rowPrefix, accentColor, onSelectProfile }) => {
  const isRose = accentColor === 'rose';
  const badgeStyle = getProfileBadgeStyle(isRose, isDark);

  if (onSelectProfile) {
    return (
      <td className="py-2.5 px-3">
        <button
          type="button"
          data-testid={`${rowPrefix}-profile-${item.id}`}
          onClick={() => onSelectProfile(profileText)}
          className={classNames(
            "inline-flex items-center gap-1 badge-chip text-[10px] font-medium truncate max-w-[180px] cursor-pointer transition-colors text-left",
            badgeStyle,
            isDark ? "hover:bg-indigo-500/20" : "hover:bg-indigo-100"
          )}
          title={`Canvas Document: ${profileText}`}
        >
          <span className="text-slate-400 font-normal">Profile:</span>
          <span className="font-semibold truncate">{profileText}</span>
        </button>
      </td>
    );
  }

  return (
    <td className="py-2.5 px-3">
      <span
        data-testid={`${rowPrefix}-profile-${item.id}`}
        className={classNames(
          "inline-flex items-center gap-1 badge-chip text-[10px] font-medium truncate max-w-[180px]",
          badgeStyle
        )}
        title={`Canvas Document: ${profileText}`}
      >
        <span className="text-slate-400 font-normal">Profile:</span>
        <span className="font-semibold truncate">{profileText}</span>
      </span>
    </td>
  );
};

const ResourceComponentCell: React.FC<{
  readonly item: OverviewItem;
  readonly hasComponent: boolean;
  readonly rowPrefix: string;
  readonly accentColor: 'teal' | 'rose';
}> = ({ item, hasComponent, rowPrefix, accentColor }) => {
  if (!hasComponent) {
    return (
      <td className="py-2.5 px-3">
        <span data-testid={`${rowPrefix}-resource-${item.id}`} className="text-slate-500 text-xs italic">
          -
        </span>
      </td>
    );
  }

  const badgeColor = accentColor === 'rose'
    ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
    : "bg-teal-500/10 text-teal-400 border-teal-500/30";

  return (
    <td className="py-2.5 px-3">
      <span
        data-testid={`${rowPrefix}-resource-${item.id}`}
        className={classNames(
          "inline-flex items-center gap-1 badge-chip text-[10px] font-medium truncate max-w-[200px]",
          badgeColor
        )}
        title={`${item.ownerNode.type}: ${item.ownerNode.label}`}
      >
        <span className="text-slate-400 font-normal">{item.ownerNode.type}:</span>
        <span className="font-semibold truncate">{item.ownerNode.label}</span>
      </span>
    </td>
  );
};

export interface ResourceTableRowProps {
  readonly item: OverviewItem;
  readonly columns: ResourceColumnVisibility;
  readonly isDark: boolean;
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly rowPrefix: string;
  readonly accentColor: 'teal' | 'rose';
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
  readonly onSelectProfile?: (profileName: string) => void;
}

export const ResourceTableRow: React.FC<ResourceTableRowProps> = ({
  item,
  columns,
  isDark,
  resourceType,
  rowPrefix,
  accentColor,
  onEditItem,
  onDeleteItem,
  onSelectProfile,
}) => {
  const hasComponent = Boolean(
    item.ownerNode?.label &&
    item.ownerNode.label !== 'Cluster Storage' &&
    item.ownerNode.label !== 'Cluster (Local Storage)' &&
    item.ownerNode.id !== 'cluster-storage' &&
    item.ownerNode.id !== ''
  );
  const profileText =
    item.profileName && item.profileName !== 'Default Profile'
      ? item.profileName
      : getCurrentSessionAutosaveKey();

  const actionHoverStyle = accentColor === 'rose'
    ? "hover:bg-rose-500/10 text-slate-400 hover:text-rose-400"
    : "hover:bg-teal-500/10 text-slate-400 hover:text-teal-400";

  return (
    <tr
      key={`${rowPrefix}-table-row-${item.ownerNode.id}-${item.id}`}
      className={classNames(
        "border-b transition-colors",
        isDark ? "border-slate-800/80 hover:bg-slate-800/30" : "border-slate-100 hover:bg-slate-50"
      )}
    >
      <td className="py-2.5 px-3">
        <span className={classNames("font-semibold text-xs truncate block max-w-[200px]", isDark ? "text-slate-200" : "text-slate-800")}>
          {item.name}
        </span>
      </td>

      {columns.profile && (
        <ResourceProfileCell
          item={item}
          isDark={isDark}
          profileText={profileText}
          rowPrefix={rowPrefix}
          accentColor={accentColor}
          onSelectProfile={onSelectProfile}
        />
      )}

      {columns.component && (
        <ResourceComponentCell
          item={item}
          hasComponent={hasComponent}
          rowPrefix={rowPrefix}
          accentColor={accentColor}
        />
      )}

      <td className="py-2.5 px-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            title={`Edit ${resourceType} ${item.name}`}
            onClick={() => onEditItem(item)}
            className={classNames("p-1.5 rounded transition-colors cursor-pointer", actionHoverStyle)}
          >
            <Edit2 size={13} />
          </button>
          <button
            type="button"
            title={`Delete ${resourceType} ${item.name}`}
            onClick={() => onDeleteItem(item)}
            className={classNames("p-1.5 rounded transition-colors cursor-pointer", actionHoverStyle)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </td>
    </tr>
  );
};
