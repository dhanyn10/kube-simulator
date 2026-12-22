import React from 'react';
import { LucideIcon } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { K8sNodeData } from '@/types';
import { useAttachedResourceSettings } from './useAttachedResourceSettings';
import type { BaseResourceItem } from './useAttachedResourceSettings';

export type { BaseResourceItem };

export interface AttachedResourceSettingsSectionProps<T extends BaseResourceItem> {
  readonly data: K8sNodeData;
  readonly nodeId: string;
  readonly resourceKey: keyof K8sNodeData;
  readonly resourceName: string;
  readonly logResourceName?: string;
  readonly icon: LucideIcon;
  readonly badgeBgColorClass?: string;
  readonly darkBorderColorClass?: string;
  readonly darkTextColorClass?: string;
  readonly darkHoverBorderClass?: string;
  readonly lightBgColorClass?: string;
  readonly lightBorderColorClass?: string;
  readonly lightTextColorClass?: string;
  readonly lightHoverBorderClass?: string;
  readonly onSaveItem?: (item: T) => void;
  readonly onDeleteItem?: (itemId: string, itemName: string) => void;
  readonly renderListModal: (props: {
    readonly isOpen: boolean;
    readonly onClose: () => void;
    readonly targetNodeLabel: string;
    readonly items: readonly T[];
    readonly onEditItem: (item: T) => void;
    readonly onDeleteItem: (itemId: string, itemName: string) => void;
    readonly onAddNewItem: () => void;
  }) => React.ReactElement;
  readonly renderEditModal: (props: {
    readonly isOpen: boolean;
    readonly onClose: () => void;
    readonly targetNodeId: string;
    readonly targetNodeLabel: string;
    readonly initialItem: T | null;
    readonly onSave: (item: T) => void;
  }) => React.ReactElement;
}

/**
 * Generic section rendering attached configurable resources (ConfigMaps, Secrets, Roles,
 * HPAs...) for a node — shows a summary row for each attached item, plus "Add New Item"
 * button and delegated List/Edit modals (renderListModal/renderEditModal).
 *
 * @param props - Rendering context including the node data, resource key/name, icon, color classes, and modal renderers.
 * @returns Section JSX or null when nothing is attached.
 */
export function AttachedResourceSettingsSection<T extends BaseResourceItem>({
  data,
  nodeId,
  resourceKey,
  resourceName,
  logResourceName,
  icon: Icon,
  badgeBgColorClass = "bg-indigo-600",
  darkBorderColorClass = "border-indigo-500/50",
  darkTextColorClass = "text-indigo-400",
  darkHoverBorderClass = "hover:border-indigo-400",
  lightBgColorClass = "bg-indigo-50",
  lightBorderColorClass = "border-indigo-200",
  lightTextColorClass = "text-indigo-600",
  lightHoverBorderClass = "hover:border-indigo-400",
  onSaveItem,
  onDeleteItem,
  renderListModal,
  renderEditModal,
}: AttachedResourceSettingsSectionProps<T>): React.ReactElement | null {
  const {
    colorMode,
    items,
    editingItem,
    isEditModalOpen,
    setIsEditModalOpen,
    isListModalOpen,
    setIsListModalOpen,
    targetNodeLabel,
    handleOpenEdit,
    handleAddNew,
    handleDeleteItem,
    handleSaveItem,
  } = useAttachedResourceSettings<T>(data, nodeId, resourceKey, resourceName, logResourceName, onSaveItem, onDeleteItem);

  if (items.length === 0) return null;

  return (
    <>
      {/* Single Attached Hero Item Trigger Button with Notification Badge */}
      <div className="relative group inline-block">
        <button
          type="button"
          onClick={() => setIsListModalOpen(true)}
          className={classNames(
            "p-2 rounded-md border flex items-center justify-center transition-all cursor-pointer relative shadow-sm hover:scale-105",
            colorMode === 'dark'
              ? classNames("bg-slate-900/80", darkBorderColorClass, darkTextColorClass, darkHoverBorderClass)
              : classNames(lightBgColorClass, lightBorderColorClass, lightTextColorClass, lightHoverBorderClass)
          )}
          title={`Attached ${resourceName}s (${items.length})`}
        >
          <Icon size={18} />

          {/* Notification Badge with Number (Only rendered when count > 1) */}
          {items.length > 1 && (
            <span className={classNames(
              "absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full text-white text-[9px] font-bold font-mono flex items-center justify-center shadow-md border border-slate-900 animate-in zoom-in-75 duration-150",
              badgeBgColorClass
            )}>
              {items.length}
            </span>
          )}
        </button>
      </div>

      {/* Resource List Modal */}
      {renderListModal({
        isOpen: isListModalOpen,
        onClose: () => setIsListModalOpen(false),
        targetNodeLabel,
        items,
        onEditItem: handleOpenEdit,
        onDeleteItem: handleDeleteItem,
        onAddNewItem: handleAddNew,
      })}

      {/* Resource Edit Modal */}
      {renderEditModal({
        isOpen: isEditModalOpen,
        onClose: () => setIsEditModalOpen(false),
        targetNodeId: nodeId,
        targetNodeLabel,
        initialItem: editingItem,
        onSave: handleSaveItem,
      })}
    </>
  );
}
