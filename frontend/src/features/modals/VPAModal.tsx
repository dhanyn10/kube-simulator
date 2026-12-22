import React from 'react';
import { Modal } from '@/features/ui/Modal';
import { RecordedProfileList, type ProfileDetailColumn } from '@/features/workload/RecordedProfileList';
import { SelectorGroup } from '@/features/ui/SelectorGroup';
import { ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import {
  ProfileFormBackButton,
  ProfileModalFooter,
  profileFormInputClass,
  useRecordedProfileModal,
  type ProfileColorMode,
} from '@/features/workload/ProfileModalParts';
import { K8sVpaItem, VpaUpdateMode } from '@/types';
import { useFlowStore } from '@/store';
import { useVpaModal } from './useVpaModal';
import {
  deleteVpaLibraryItem,
  duplicateVpaLibraryItem,
} from '@/features/workload/vpaItemActions';

type ModalMode = 'form' | 'list';

interface VPAModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialVpa?: K8sVpaItem | null;
  readonly onSave: (vpaItem: K8sVpaItem) => void;
  readonly initialViewMode?: ModalMode;
}

const UPDATE_MODE_OPTIONS: Array<{ label: string; value: VpaUpdateMode }> = [
  { label: 'Off', value: 'Off' },
  { label: 'Initial', value: 'Initial' },
  { label: 'Recreate', value: 'Recreate' },
  { label: 'Auto', value: 'Auto' },
];

const MODE_HINTS: Record<VpaUpdateMode, string> = {
  Off: 'Only produces recommendations; it never changes requests automatically.',
  Initial: 'Applies recommendations only when pods are first created.',
  Recreate: 'Applies recommendations by recreating pods when needed.',
  Auto: 'Applies recommendations continuously, recreating pods as required.',
};

const VPA_DETAIL_COLUMNS: ProfileDetailColumn[] = [
  {
    key: 'update-mode',
    label: 'Update Mode',
    render: (row) => (
      <span className="font-mono">{(row.rawItem as K8sVpaItem).updateMode || 'Off'}</span>
    ),
  },
];

interface VpaFormViewProps {
  readonly colorMode: ProfileColorMode;
  readonly vpaName: string;
  readonly setVpaName: (value: string) => void;
  readonly updateMode: VpaUpdateMode;
  readonly setUpdateMode: (value: VpaUpdateMode) => void;
  readonly onBack: () => void;
}

const VpaFormView: React.FC<VpaFormViewProps> = ({
  colorMode,
  vpaName,
  setVpaName,
  updateMode,
  setUpdateMode,
  onBack,
}) => {
  const inputClass = profileFormInputClass(colorMode, 'focus:ring-2 focus:ring-emerald-500/50');

  return (
    <div className="space-y-4">
      <ProfileFormBackButton
        noun="VPA"
        accentTextClass="text-emerald-400 hover:text-emerald-300"
        testId="vpa-header-back-button"
        onBack={onBack}
      />

      <div>
        <label htmlFor="vpa-name-input" className="form-label">
          VPA Name
        </label>
        <input
          id="vpa-name-input"
          type="text"
          value={vpaName}
          onChange={(e) => setVpaName(e.target.value)}
          placeholder="e.g. app-vpa"
          maxLength={63}
          className={inputClass}
        />
      </div>

      <div>
        <span className="form-label">Update Mode</span>
        <div className="mt-2">
          <SelectorGroup
            options={UPDATE_MODE_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
            currentValue={updateMode}
            onSelect={(val) => setUpdateMode(val as VpaUpdateMode)}
            colorMode={colorMode}
            activeColorClass="bg-emerald-600 border-emerald-600 text-white"
          />
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
          {MODE_HINTS[updateMode]}
        </p>
      </div>
    </div>
  );
};

/**
 * Modal for creating/editing a VerticalPodAutoscaler attached to a workload, with
 * a recorded-profile list (reuse / duplicate / delete) mirroring the HPA modal.
 */
export const VPAModal: React.FC<VPAModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialVpa,
  onSave,
  initialViewMode = 'form',
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const savedVpas = useFlowStore((state) => state.savedVpas);

  const {
    vpaName,
    setVpaName,
    updateMode,
    setUpdateMode,
    handleSave,
    loadVpa,
    editingItemId,
  } = useVpaModal(isOpen, targetNodeId, initialVpa, onSave, onClose);

  const {
    mode,
    setMode,
    search,
    setSearch,
    overviewItems,
    handleNew,
    handleSelect,
  } = useRecordedProfileModal<K8sVpaItem>({
    isOpen,
    initialItem: initialVpa,
    initialViewMode,
    resourceType: 'VPA',
    savedResources: savedVpas,
    loadItem: loadVpa,
  });

  if (!isOpen) return null;

  const isListView = mode === 'list';
  const formTitle = editingItemId ? 'Edit VPA Autoscaling' : 'Attach VPA Autoscaling';
  const formSubtitle = targetNodeLabel
    ? `Target card: ${targetNodeLabel}`
    : 'Configure VerticalPodAutoscaler';
  const modalTitle = isListView ? 'VPA List' : formTitle;
  const modalSubtitle = isListView ? 'Reuse recorded VPA profiles across canvases' : formSubtitle;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      icon={ArrowsFromAxisVerticalIcon}
      iconColorClass="text-emerald-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[72vh]"
      footer={(
        <ProfileModalFooter
          mode={mode}
          colorMode={colorMode}
          hasExistingProfile={Boolean(editingItemId)}
          noun="VPA"
          accent="emerald"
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
          accent="emerald"
          icon={ArrowsFromAxisVerticalIcon}
          emptyText='No recorded VPA profiles yet. Click "+ New VPA" to create one.'
          detailColumns={VPA_DETAIL_COLUMNS}
          onReuse={(row) => {
            onSave(row.rawItem as K8sVpaItem);
            onClose();
          }}
          onEdit={(row) => handleSelect(row.rawItem as K8sVpaItem)}
          onDuplicate={(row) => duplicateVpaLibraryItem(row.id)}
          onDelete={(row) => deleteVpaLibraryItem(row.id, row.name)}
        />
      )}

      {!isListView && (
        <VpaFormView
          colorMode={colorMode}
          vpaName={vpaName}
          setVpaName={setVpaName}
          updateMode={updateMode}
          setUpdateMode={setUpdateMode}
          onBack={() => setMode('list')}
        />
      )}
    </Modal>
  );
};
