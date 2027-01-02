import React from 'react';
import { ArrowsFromAxisHorizontalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { AttachedResourceListModal } from './AttachedResourceListModal';
import { HpaAttachedDetails } from './autoscalingListDetails';
import { K8sHpaItem } from '@/types';

interface HPAListModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetNodeLabel?: string;
  hpas: K8sHpaItem[];
  onEditHpa: (hpa: K8sHpaItem) => void;
  onDeleteHpa: (hpaId: string, hpaName: string) => void;
  onAddNewHpa: () => void;
}

/**
 * Modal listing HPAs attached to a node (via `AttachedResourceListModal`) with edit/delete actions.
 */
export const HPAListModal: React.FC<HPAListModalProps> = ({
  isOpen,
  onClose,
  targetNodeLabel,
  hpas,
  onEditHpa,
  onDeleteHpa,
  onAddNewHpa,
}) => {
  return (
    <AttachedResourceListModal<K8sHpaItem>
      isOpen={isOpen}
      onClose={onClose}
      title="Attached HPA Autoscalers"
      subtitle={targetNodeLabel ? `Node: ${targetNodeLabel}` : 'Manage attached HPA Autoscalers'}
      icon={ArrowsFromAxisHorizontalIcon}
      iconColorClass="text-fuchsia-400"
      buttonBgColorClass="bg-fuchsia-600 hover:bg-fuchsia-500"
      hoverIconColorClass="hover:text-fuchsia-300 hover:bg-fuchsia-500/10"
      items={hpas.filter(Boolean)}
      emptyText="No HPA autoscalers attached to this node."
      addLabel="Add HPA"
      itemTypeName="HPA"
      renderItemDetails={(hpa) => <HpaAttachedDetails hpa={hpa} hpas={hpas} />}
      onEditItem={onEditHpa}
      onDeleteItem={onDeleteHpa}
      onAddNewItem={onAddNewHpa}
    />
  );
};
