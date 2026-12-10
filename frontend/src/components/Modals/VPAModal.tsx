import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Modal } from './Modal';
import { RecordedProfileList, type ProfileDetailColumn } from './RecordedProfileList';
import { SelectorGroup } from '@/components/UI/SelectorGroup';
import { ArrowsFromAxisVerticalIcon } from '@/components/UI/icons/ArrowsFromAxisIcons';
import { K8sVpaItem, VpaUpdateMode } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { cn } from '@/lib/utils';
import { useVpaModal } from '@/activities/modals/useVpaModal';
import { extractAllOverviewItems } from '@/activities/modals/attachedResourceOverviewHelpers';
import {
  deleteVpaLibraryItem,
  duplicateVpaLibraryItem,
} from '@/activities/config/vpaItemActions';

type ColorMode = 'dark' | 'light';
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
  readonly colorMode: ColorMode;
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
  const inputClass = cn(
    'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all',
    colorMode === 'dark'
      ? 'bg-slate-950 border-slate-800 text-slate-100'
      : 'bg-slate-50 border-slate-300 text-slate-900'
  );

  return (
    <div className="space-y-4">
      <div className="section-header-bordered">
        <button
          type="button"
          data-testid="vpa-header-back-button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft size={13} />
          <span>Back to VPA list</span>
        </button>
      </div>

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

const VpaFooter: React.FC<{
  readonly mode: ModalMode;
  readonly colorMode: ColorMode;
  readonly hasExistingProfile: boolean;
  readonly onNew: () => void;
  readonly onClose: () => void;
  readonly onSave: () => void;
}> = ({ mode, colorMode, hasExistingProfile, onNew, onClose, onSave }) => {
  const cancelClass = cn(
    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
    colorMode === 'dark'
      ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
  );

  if (mode === 'list') {
    return (
      <div className="flex items-center justify-between w-full">
        <button
          type="button"
          onClick={onNew}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer"
        >
          + New VPA
        </button>
        <button type="button" onClick={onClose} className={cancelClass}>
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button type="button" onClick={onClose} className={cancelClass}>
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer"
      >
        {hasExistingProfile ? 'Update VPA' : 'Attach VPA'}
      </button>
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
  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const [mode, setMode] = useState<ModalMode>('form');
  const [search, setSearch] = useState('');

  const {
    vpaName,
    setVpaName,
    updateMode,
    setUpdateMode,
    handleSave,
    loadVpa,
    editingItemId,
  } = useVpaModal(isOpen, targetNodeId, initialVpa, onSave, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setMode(initialVpa ? 'form' : initialViewMode);
  }, [isOpen, initialVpa, initialViewMode]);

  const currentProfileName = getActiveProfileName(currentProject);
  const overviewItems = useMemo(
    () => extractAllOverviewItems(nodes, 'VPA', savedVpas, currentProfileName),
    [nodes, savedVpas, currentProfileName]
  );

  const handleNewProfile = () => {
    loadVpa(null);
    setMode('form');
  };
  const handleSelectProfile = (item: K8sVpaItem) => {
    loadVpa(item);
    setMode('form');
  };
  const handleReuseProfile = (item: K8sVpaItem) => {
    onSave(item);
    onClose();
  };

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
        <VpaFooter
          mode={mode}
          colorMode={colorMode}
          hasExistingProfile={Boolean(editingItemId)}
          onNew={handleNewProfile}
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
          onReuse={(row) => handleReuseProfile(row.rawItem as K8sVpaItem)}
          onEdit={(row) => handleSelectProfile(row.rawItem as K8sVpaItem)}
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
