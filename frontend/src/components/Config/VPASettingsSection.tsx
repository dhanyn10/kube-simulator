import React, { useCallback } from 'react';
import { ArrowsFromAxisVerticalIcon } from '@/components/UI/icons/ArrowsFromAxisIcons';
import { K8sNodeData, K8sVpaItem } from '@/types';
import { VPAModal } from '@/components/Modals/VPAModal';
import { VPAListModal } from '@/components/Modals/VPAListModal';
import { AttachedResourceSettingsSection } from './AttachedResourceSettingsSection';
import { detachVpaItem, saveVpaItem } from '@/activities/config/vpaItemActions';

interface VPASettingsSectionProps {
  data: K8sNodeData;
  nodeId: string;
}

/**
 * Settings section for attached VerticalPodAutoscaler profiles on a workload card.
 * Mirrors `HPASettingsSection`: delegates to `AttachedResourceSettingsSection` with
 * VPA list/edit modals. Profiles live in a global library for cross-canvas reuse.
 */
export const VPASettingsSection: React.FC<VPASettingsSectionProps> = ({ data, nodeId }) => {
  const handleSave = useCallback((item: K8sVpaItem) => {
    saveVpaItem(item, nodeId);
  }, [nodeId]);

  const handleDelete = useCallback((itemId: string, itemName: string) => {
    detachVpaItem(nodeId, itemId, itemName);
  }, [nodeId]);

  return (
    <AttachedResourceSettingsSection<K8sVpaItem>
      data={data}
      nodeId={nodeId}
      resourceKey="vpas"
      resourceName="VPA"
      logResourceName="VPA"
      onSaveItem={handleSave}
      onDeleteItem={handleDelete}
      icon={ArrowsFromAxisVerticalIcon}
      badgeBgColorClass="bg-emerald-600"
      darkBorderColorClass="border-emerald-500/50"
      darkTextColorClass="text-emerald-400"
      darkHoverBorderClass="hover:border-emerald-400"
      lightBgColorClass="bg-emerald-50"
      lightBorderColorClass="border-emerald-200"
      lightTextColorClass="text-emerald-600"
      lightHoverBorderClass="hover:border-emerald-400"
      renderListModal={({ isOpen, onClose, targetNodeLabel, items, onEditItem, onDeleteItem, onAddNewItem }) => (
        <VPAListModal
          isOpen={isOpen}
          onClose={onClose}
          targetNodeLabel={targetNodeLabel}
          vpas={[...items]}
          onEditVpa={onEditItem}
          onDeleteVpa={onDeleteItem}
          onAddNewVpa={onAddNewItem}
        />
      )}
      renderEditModal={({ isOpen, onClose, targetNodeId, targetNodeLabel, initialItem, onSave }) => (
        <VPAModal
          isOpen={isOpen}
          onClose={onClose}
          targetNodeId={targetNodeId}
          targetNodeLabel={targetNodeLabel}
          initialVpa={initialItem}
          onSave={onSave}
        />
      )}
    />
  );
};
