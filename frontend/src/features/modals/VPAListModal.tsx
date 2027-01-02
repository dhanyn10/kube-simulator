import React from 'react';
import { ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { AttachedResourceListModal } from './AttachedResourceListModal';
import { VpaAttachedDetails } from './autoscalingListDetails';
import { K8sVpaItem } from '@/types';

interface VPAListModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetNodeLabel?: string;
  vpas: K8sVpaItem[];
  onEditVpa: (vpa: K8sVpaItem) => void;
  onDeleteVpa: (vpaId: string, vpaName: string) => void;
  onAddNewVpa: () => void;
}

/**
 * Modal listing VerticalPodAutoscalers attached to a node (via
 * `AttachedResourceListModal`) with edit/delete actions.
 */
export const VPAListModal: React.FC<VPAListModalProps> = ({
  isOpen,
  onClose,
  targetNodeLabel,
  vpas,
  onEditVpa,
  onDeleteVpa,
  onAddNewVpa,
}) => {
  return (
    <AttachedResourceListModal<K8sVpaItem>
      isOpen={isOpen}
      onClose={onClose}
      title="Attached Vertical Pod Autoscalers"
      subtitle={targetNodeLabel ? `Node: ${targetNodeLabel}` : 'Manage attached VPAs'}
      icon={ArrowsFromAxisVerticalIcon}
      iconColorClass="text-emerald-400"
      buttonBgColorClass="bg-emerald-600 hover:bg-emerald-500"
      hoverIconColorClass="hover:text-emerald-300 hover:bg-emerald-500/10"
      items={vpas.filter(Boolean)}
      emptyText="No Vertical Pod Autoscalers attached to this node."
      addLabel="Add VPA"
      itemTypeName="VPA"
      renderItemDetails={(vpa) => <VpaAttachedDetails vpa={vpa} vpas={vpas} />}
      onEditItem={onEditVpa}
      onDeleteItem={onDeleteVpa}
      onAddNewItem={onAddNewVpa}
    />
  );
};
