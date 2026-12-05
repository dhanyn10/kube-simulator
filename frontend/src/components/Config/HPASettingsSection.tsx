import React, { useCallback } from 'react';
import { Activity } from 'lucide-react';
import { K8sNodeData, K8sHpaItem } from '@/types';
import { HPAModal } from '@/components/Modals/HPAModal';
import { HPAListModal } from '@/components/Modals/HPAListModal';
import { AttachedResourceSettingsSection } from './AttachedResourceSettingsSection';
import { detachHpaItem, saveHpaItem } from '@/activities/config/hpaItemActions';

interface HPASettingsSectionProps {
  data: K8sNodeData;
  nodeId: string;
}

/**
 * Settings section for the HPA resource type on a node card: delegates to
 * `AttachedResourceSettingsSection` with HPA list/edit modals. HPA profiles are
 * stored in a global library so they can be reused across canvases.
 */
export const HPASettingsSection: React.FC<HPASettingsSectionProps> = ({ data, nodeId }) => {
  const handleSave = useCallback((item: K8sHpaItem) => {
    saveHpaItem(item, nodeId);
  }, [nodeId]);

  const handleDelete = useCallback((itemId: string, itemName: string) => {
    detachHpaItem(nodeId, itemId, itemName);
  }, [nodeId]);

  return (
    <AttachedResourceSettingsSection<K8sHpaItem>
      data={data}
      nodeId={nodeId}
      resourceKey="hpas"
      resourceName="HPA"
      logResourceName="HPA"
      onSaveItem={handleSave}
      onDeleteItem={handleDelete}
      icon={Activity}
      badgeBgColorClass="bg-fuchsia-600"
      darkBorderColorClass="border-fuchsia-500/50"
      darkTextColorClass="text-fuchsia-400"
      darkHoverBorderClass="hover:border-fuchsia-400"
      lightBgColorClass="bg-fuchsia-50"
      lightBorderColorClass="border-fuchsia-200"
      lightTextColorClass="text-fuchsia-600"
      lightHoverBorderClass="hover:border-fuchsia-400"
      renderListModal={({ isOpen, onClose, targetNodeLabel, items, onEditItem, onDeleteItem, onAddNewItem }) => (
        <HPAListModal
          isOpen={isOpen}
          onClose={onClose}
          targetNodeLabel={targetNodeLabel}
          hpas={[...items]}
          onEditHpa={onEditItem}
          onDeleteHpa={onDeleteItem}
          onAddNewHpa={onAddNewItem}
        />
      )}
      renderEditModal={({ isOpen, onClose, targetNodeId, targetNodeLabel, initialItem, onSave }) => (
        <HPAModal
          isOpen={isOpen}
          onClose={onClose}
          targetNodeId={targetNodeId}
          targetNodeLabel={targetNodeLabel}
          initialHpa={initialItem}
          onSave={onSave}
        />
      )}
    />
  );
};
