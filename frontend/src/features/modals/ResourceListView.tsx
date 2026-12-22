import React, { useState, useRef } from 'react';
import { Search } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { useOutsideMouseDown } from '@/hooks/useOutsideMouseDown';
import { useResourceColumnVisibility } from './useResourceColumnVisibility';
import { ResourceColumnDropdown } from './resourceColumnDropdown';
import { ResourceTableHeader, ResourceTableRow } from './resourceTableParts';

export {
  type ResourceColumnVisibility,
  getInitialResourceColumnVisibility,
  useResourceColumnVisibility,
} from './useResourceColumnVisibility';

export interface ResourceListViewProps {
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly storageKey: string;
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly items: readonly OverviewItem[];
  readonly isDark: boolean;
  readonly emptyIcon: React.ComponentType<{ size?: number; className?: string }>;
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
  readonly onSelectProfile?: (profileName: string) => void;
  readonly accentColor?: 'teal' | 'rose';
}

/**
 * Generic list view used by config map/secret/HPA/resource limit list modals:
 * shows items in a table with pagination, column visibility toggle, search, precedence view.
 *
 * @param props - `ResourceListViewProps` (resourceType, storageKey, items, callbacks...).
 * @returns List view JSX.
 */
export const ResourceListView: React.FC<ResourceListViewProps> = ({
  resourceType,
  storageKey,
  search,
  onSearchChange,
  items,
  isDark,
  emptyIcon: EmptyIcon,
  onEditItem,
  onDeleteItem,
  onSelectProfile,
  accentColor = 'teal',
}) => {
  const { columns, toggleColumn } = useResourceColumnVisibility(storageKey);
  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const prefix = resourceType === 'Secret' ? 'secret-' : '';
  const rowPrefix = resourceType === 'Secret' ? 'sec' : 'cm';

  useOutsideMouseDown(dropdownRef, isColumnDropdownOpen, () => {
    setIsColumnDropdownOpen(false);
  });

  const colSpanCount = 2 + (columns.profile ? 1 : 0) + (columns.component ? 1 : 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="search-input-icon" />
          <input
            type="text"
            placeholder={`Search ${resourceType} by name, profile, or resource...`}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={classNames(
              "w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border outline-none transition-colors",
              isDark
                ? "bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500"
                : "bg-white border-slate-300 text-slate-800 placeholder:text-slate-400",
              accentColor === 'rose' ? "focus:border-rose-500" : "focus:border-teal-500"
            )}
          />
        </div>

        <ResourceColumnDropdown
          isOpen={isColumnDropdownOpen}
          onToggleOpen={() => setIsColumnDropdownOpen((prev) => !prev)}
          columns={columns}
          onToggleColumn={toggleColumn}
          isDark={isDark}
          dropdownRef={dropdownRef}
          prefix={prefix}
          accentColor={accentColor}
        />
      </div>

      <div
        className={classNames(
          "rounded-lg border overflow-hidden max-h-[50vh] overflow-y-auto custom-scrollbar",
          isDark ? "border-slate-800 bg-slate-900/40" : "border-slate-200 bg-white"
        )}
      >
        <table className="w-full text-left border-collapse text-xs">
          <ResourceTableHeader resourceType={resourceType} columns={columns} isDark={isDark} />
          <tbody className="divide-y divide-slate-800/40">
            {items.length === 0 ? (
              <tr>
                <td colSpan={colSpanCount} className="text-center py-10 px-4">
                  <EmptyIcon
                    size={32}
                    className={classNames(
                      "mx-auto mb-2 opacity-30",
                      accentColor === 'rose' ? "text-rose-400" : "text-teal-400"
                    )}
                  />
                  <p className="text-xs text-slate-400 font-medium">
                    {`No ${resourceType}s available. Click "+ Add ${resourceType}" below to create one.`}
                  </p>
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <ResourceTableRow
                  key={`${rowPrefix}-row-${item.ownerNode.id}-${item.id}`}
                  item={item}
                  columns={columns}
                  isDark={isDark}
                  resourceType={resourceType}
                  rowPrefix={rowPrefix}
                  accentColor={accentColor}
                  onEditItem={onEditItem}
                  onDeleteItem={onDeleteItem}
                  onSelectProfile={onSelectProfile}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
