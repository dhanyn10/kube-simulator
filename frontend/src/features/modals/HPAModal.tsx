import React from 'react';
import { ArrowsFromAxisHorizontalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { Modal } from '@/features/ui/Modal';
import { RecordedProfileList } from '@/features/workload/RecordedProfileList';
import {
  ProfileModalFooter,
  useRecordedProfileModal,
} from '@/features/workload/ProfileModalParts';
import { K8sHpaItem } from '@/types';
import { useFlowStore } from '@/store';
import { useHpaModal } from './useHpaModal';
import {
  deleteHpaLibraryItem,
  duplicateHpaLibraryItem,
} from '@/features/workload/hpaItemActions';
import { HPA_DETAIL_COLUMNS, HpaFormView } from './hpaModalParts';

type ModalMode = 'form' | 'list';

interface HPAModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialHpa?: K8sHpaItem | null;
  readonly onSave: (hpaItem: K8sHpaItem) => void;
  readonly initialViewMode?: ModalMode;
}

/**
 * Modal for creating/editing an HPA (min/max replicas, CPU target) attached to a target node
 * (uses `useHpaModal` for state and saves via `onSave`). The list mode mirrors the reusable
 * Resource Limit library so profiles can be reused across canvases.
 */
export const HPAModal: React.FC<HPAModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialHpa,
  onSave,
  initialViewMode = 'form',
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const savedHpas = useFlowStore((state) => state.savedHpas);

  const {
    hpaName,
    setHpaName,
    minReplicas,
    setMinReplicas,
    maxReplicas,
    setMaxReplicas,
    targetCPU,
    setTargetCPU,
    targetMemory,
    setTargetMemory,
    handleSave,
    loadHpa,
    editingItemId,
  } = useHpaModal(isOpen, targetNodeId, initialHpa, onSave, onClose);

  const {
    mode,
    setMode,
    search,
    setSearch,
    overviewItems,
    handleNew,
    handleSelect,
  } = useRecordedProfileModal<K8sHpaItem>({
    isOpen,
    initialItem: initialHpa,
    initialViewMode,
    resourceType: 'HPA',
    savedResources: savedHpas,
    loadItem: loadHpa,
  });

  if (!isOpen) return null;

  const isListView = mode === 'list';
  const formTitle = editingItemId ? 'Edit HPA Autoscaling' : 'Attach HPA Autoscaling';
  const formSubtitle = targetNodeLabel
    ? `Target card: ${targetNodeLabel}`
    : 'Configure HorizontalPodAutoscaler';
  const modalTitle = isListView ? 'HPA List' : formTitle;
  const modalSubtitle = isListView ? 'Reuse recorded HPA profiles across canvases' : formSubtitle;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      icon={ArrowsFromAxisHorizontalIcon}
      iconColorClass="text-fuchsia-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[72vh]"
      footer={(
        <ProfileModalFooter
          mode={mode}
          colorMode={colorMode}
          hasExistingProfile={Boolean(editingItemId)}
          noun="HPA"
          accent="fuchsia"
          onNew={handleNew}
          onClose={onClose}
          onSave={handleSave}
        />
      )}
    >
      {isListView && (
        <RecordedProfileList
          colorMode={colorMode}
          rows={overviewItems}
          search={search}
          onSearchChange={setSearch}
          activeProfileId={editingItemId}
          accent="fuchsia"
          icon={ArrowsFromAxisHorizontalIcon}
          emptyText='No recorded HPA profiles yet. Click "+ New HPA" to create one.'
          detailColumns={HPA_DETAIL_COLUMNS}
          onReuse={(row) => {
            onSave(row.rawItem as K8sHpaItem);
            onClose();
          }}
          onEdit={(row) => handleSelect(row.rawItem as K8sHpaItem)}
          onDuplicate={(row) => duplicateHpaLibraryItem(row.id)}
          onDelete={(row) => deleteHpaLibraryItem(row.id, row.name)}
        />
      )}

      {!isListView && (
        <HpaFormView
          colorMode={colorMode}
          hpaName={hpaName}
          setHpaName={setHpaName}
          minReplicas={minReplicas}
          setMinReplicas={setMinReplicas}
          maxReplicas={maxReplicas}
          setMaxReplicas={setMaxReplicas}
          targetCPU={targetCPU}
          setTargetCPU={setTargetCPU}
          targetMemory={targetMemory}
          setTargetMemory={setTargetMemory}
          onBack={() => setMode('list')}
        />
      )}
    </Modal>
  );
};
