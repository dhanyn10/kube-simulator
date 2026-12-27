import { useEffect } from 'react';
import { useFlowStore } from '@/store/useFlowStore';
import { useTrafficWeightModal } from './useTrafficWeightModal';
import { TrafficWeightProfileGallery } from './TrafficWeightProfileGallery';
import { TrafficWeightProfileEditor } from './TrafficWeightProfileEditor';

interface InternetProfileWeightPanelProps {
  readonly isOpen: boolean;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly onDraftChange?: (hasDraft: boolean) => void;
}

/**
 * Weight tab content inside the Internet Connection Profile modal. Selects,
 * edits, persists and applies the connection load weight/mix profile.
 */
export const InternetProfileWeightPanel = ({
  isOpen,
  selectedNode,
  performUpdate,
  onDraftChange,
}: InternetProfileWeightPanelProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const {
    profiles,
    activeProfileName,
    draft,
    setDraft,
    nameError,
    saveError,
    isSaving,
    isSimulating,
    handleApplyProfile,
    handleClearProfile,
    handleCreateCustom,
    handleEditProfile,
    handleSaveDraft,
    handleDeleteProfile,
  } = useTrafficWeightModal(isOpen, selectedNode, performUpdate);

  useEffect(() => {
    onDraftChange?.(Boolean(draft));
  }, [draft, onDraftChange]);

  useEffect(() => () => onDraftChange?.(false), [onDraftChange]);

  if (draft) {
    return (
      <TrafficWeightProfileEditor
        draft={draft}
        nameError={nameError}
        saveError={saveError}
        colorMode={colorMode}
        isSimulating={isSimulating}
        isSaving={isSaving}
        onChange={setDraft}
        onSave={handleSaveDraft}
        onCancel={() => setDraft(null)}
      />
    );
  }

  return (
    <TrafficWeightProfileGallery
      profiles={profiles}
      activeProfileName={activeProfileName}
      saveError={saveError}
      colorMode={colorMode}
      isSimulating={isSimulating}
      onApplyProfile={handleApplyProfile}
      onEditProfile={handleEditProfile}
      onDeleteProfile={handleDeleteProfile}
      onClearProfile={handleClearProfile}
      onCreateCustom={handleCreateCustom}
    />
  );
};
