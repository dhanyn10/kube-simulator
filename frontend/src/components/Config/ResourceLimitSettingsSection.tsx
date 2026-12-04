import React, { useCallback, useState } from 'react';
import { Gauge, Library } from 'lucide-react';
import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { ResourceLimitModal } from '@/components/Modals/ResourceLimitModal';
import { ResourceLimitListModal } from '@/components/Modals/ResourceLimitListModal';
import { ResourceLimitLibraryModal } from '@/components/Modals/ResourceLimitLibraryModal';
import { AttachedResourceSettingsSection } from './AttachedResourceSettingsSection';
import { cn } from '@/lib/utils';
import { resolveResourceLimitItem } from '@/lib/resourceLimitItems';
import { useFlowStore } from '@/store';
import {
  attachResourceLimitLibraryItem,
  deleteResourceLimitLibraryItem,
  detachResourceLimitItem,
  duplicateResourceLimitLibraryItem,
  saveResourceLimitItem,
  saveResourceLimitOverride,
} from '@/activities/config/resourceLimitItemActions';

interface ResourceLimitSettingsSectionProps {
  data: K8sNodeData;
  nodeId: string;
}

type ModalTarget = {
  readonly mode: 'create' | 'edit' | 'override';
  readonly item: K8sResourceLimitItem | null;
};

/**
 * Settings section for ResourceLimit items on a node card. The node references
 * reusable library items instead of owning copies of their values.
 */
export const ResourceLimitSettingsSection: React.FC<ResourceLimitSettingsSectionProps> = ({ data, nodeId }) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const libraryItems = useFlowStore((state) => state.savedResourceLimits);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [target, setTarget] = useState<ModalTarget | null>(null);

  const handleSave = useCallback((item: K8sResourceLimitItem) => {
    saveResourceLimitItem(item, nodeId);
  }, [nodeId]);

  const handleDelete = useCallback((itemId: string, itemName: string) => {
    detachResourceLimitItem(nodeId, itemId, itemName);
  }, [nodeId]);

  const handleCustomize = (item: K8sResourceLimitItem) => {
    setTarget({
      mode: 'override',
      item: resolveResourceLimitItem(item, data.resourceLimitOverrides) ?? item,
    });
  };

  const handleLibrarySave = (item: K8sResourceLimitItem) => {
    if (!target) return;
    if (target.mode === 'override') {
      saveResourceLimitOverride(nodeId, item.id, item);
    } else if (target.mode === 'create') {
      saveResourceLimitItem(item, nodeId);
    } else {
      saveResourceLimitItem(item);
    }
    setTarget(null);
  };

  const activeItemId = data.resourceLimitItemId || data.resourceLimits?.[0]?.id;
  const nodeLabel = String(data.label || nodeId);

  return (
    <>
      {libraryItems.length > 0 && (
        <div className="relative inline-block">
          <button
            type="button"
            onClick={() => setIsLibraryOpen(true)}
            className={cn(
              'p-2 rounded-md border flex items-center justify-center transition-all cursor-pointer shadow-sm hover:scale-105',
              colorMode === 'dark'
                ? 'bg-slate-900/80 border-purple-500/50 text-purple-400 hover:border-purple-400'
                : 'bg-purple-50 border-purple-200 text-purple-600 hover:border-purple-400'
            )}
            title={`Resource Limit Library (${libraryItems.length})`}
          >
            <Library size={18} />
          </button>
        </div>
      )}

      <AttachedResourceSettingsSection<K8sResourceLimitItem>
        data={data}
        nodeId={nodeId}
        resourceKey="resourceLimits"
        resourceName="Resource Limit"
        logResourceName="Resource Limit"
        onSaveItem={handleSave}
        onDeleteItem={handleDelete}
        icon={Gauge}
        badgeBgColorClass="bg-purple-600"
        darkBorderColorClass="border-purple-500/50"
        darkTextColorClass="text-purple-400"
        darkHoverBorderClass="hover:border-purple-400"
        lightBgColorClass="bg-purple-50"
        lightBorderColorClass="border-purple-200"
        lightTextColorClass="text-purple-600"
        lightHoverBorderClass="hover:border-purple-400"
        renderListModal={({ isOpen, onClose, targetNodeLabel, items, onEditItem, onDeleteItem, onAddNewItem }) => (
          <ResourceLimitListModal
            isOpen={isOpen}
            onClose={onClose}
            targetNodeLabel={targetNodeLabel}
            resourceLimits={items as K8sResourceLimitItem[]}
            onOpenAddModal={onAddNewItem}
            onOpenEditModal={onEditItem}
            onDeleteItem={(id) => onDeleteItem(id, 'Resource Limit')}
          />
        )}
        renderEditModal={({ isOpen, onClose, targetNodeId, targetNodeLabel, initialItem, onSave }) => (
          <ResourceLimitModal
            isOpen={isOpen}
            onClose={onClose}
            targetNodeId={targetNodeId}
            targetNodeLabel={targetNodeLabel}
            initialResourceLimit={initialItem}
            onSave={onSave}
          />
        )}
      />

      <ResourceLimitLibraryModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        targetNodeLabel={nodeLabel}
        activeItemId={activeItemId}
        items={libraryItems}
        onAttach={(item) => {
          attachResourceLimitLibraryItem(nodeId, item.id);
          setIsLibraryOpen(false);
        }}
        onDuplicate={(item) => {
          duplicateResourceLimitLibraryItem(item.id);
        }}
        onEdit={(item) => {
          setTarget({ mode: 'edit', item });
          setIsLibraryOpen(false);
        }}
        onCustomize={(item) => {
          handleCustomize(item);
          setIsLibraryOpen(false);
        }}
        onDelete={(item) => {
          deleteResourceLimitLibraryItem(item.id, item.name);
        }}
        onCreate={() => setTarget({ mode: 'create', item: null })}
      />

      {target && (
        <ResourceLimitModal
          isOpen
          onClose={() => setTarget(null)}
          targetNodeId={nodeId}
          targetNodeLabel={nodeLabel}
          initialResourceLimit={target.item}
          onSave={handleLibrarySave}
          saveLabel={target.mode === 'override' ? 'Apply to this node only' : undefined}
        />
      )}
    </>
  );
};
