import { Gauge } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { useFlowStore } from '@/store/useFlowStore';
import { useTrafficWeightModal } from './useTrafficWeightModal';
import { TrafficWeightProfileGallery } from './TrafficWeightProfileGallery';
import { TrafficWeightProfileEditor } from './TrafficWeightProfileEditor';

interface TrafficWeightModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Modal for selecting, editing, and applying an Internet weight/mix profile.
 */
export const TrafficWeightModal = ({
  isOpen,
  onClose,
  selectedNode,
  performUpdate,
}: TrafficWeightModalProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const {
    profiles,
    activeProfileName,
    draft,
    setDraft,
    isSaving,
    isSimulating,
    handleApplyProfile,
    handleClearProfile,
    handleCreateCustom,
    handleEditProfile,
    handleSaveDraft,
    handleDeleteProfile,
  } = useTrafficWeightModal(isOpen, selectedNode, performUpdate);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Weight Profile"
      subtitle="Connection load probability and weight applied to Internet traffic"
      icon={Gauge}
      iconColorClass="text-blue-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
    >
      {draft ? (
        <TrafficWeightProfileEditor
          draft={draft}
          colorMode={colorMode}
          isSimulating={isSimulating}
          isSaving={isSaving}
          onChange={setDraft}
          onSave={handleSaveDraft}
          onCancel={() => setDraft(null)}
        />
      ) : (
        <TrafficWeightProfileGallery
          profiles={profiles}
          activeProfileName={activeProfileName}
          colorMode={colorMode}
          isSimulating={isSimulating}
          onApplyProfile={handleApplyProfile}
          onEditProfile={handleEditProfile}
          onDeleteProfile={handleDeleteProfile}
          onClearProfile={handleClearProfile}
          onCreateCustom={handleCreateCustom}
        />
      )}
    </Modal>
  );
};
