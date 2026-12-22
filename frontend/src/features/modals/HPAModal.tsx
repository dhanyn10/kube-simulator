import React from 'react';
import { ArrowsFromAxisHorizontalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { Modal } from '@/features/ui/Modal';
import { RecordedProfileList, type ProfileDetailColumn } from '@/features/workload/RecordedProfileList';
import {
  ProfileFormBackButton,
  ProfileModalFooter,
  profileFormInputClass,
  useRecordedProfileModal,
  type ProfileColorMode,
} from '@/features/workload/ProfileModalParts';
import { K8sHpaItem } from '@/types';
import { useFlowStore } from '@/store';
import { HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';
import { useHpaModal } from './useHpaModal';
import {
  deleteHpaLibraryItem,
  duplicateHpaLibraryItem,
} from '@/features/workload/hpaItemActions';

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

const formatMemoryTarget = (value: number | undefined): string =>
  value ? `${value}%` : '—';

const HPA_DETAIL_COLUMNS: ProfileDetailColumn[] = [
  {
    key: 'replicas',
    label: 'Replicas',
    render: (row) => {
      const item = row.rawItem as K8sHpaItem;
      return <span className="font-mono">{item.minReplicas} - {item.maxReplicas}</span>;
    },
  },
  {
    key: 'target-cpu',
    label: 'Target CPU',
    render: (row) => <span className="font-mono">{(row.rawItem as K8sHpaItem).targetCPU}%</span>,
  },
  {
    key: 'target-memory',
    label: 'Target Memory',
    render: (row) => (
      <span className="font-mono">{formatMemoryTarget((row.rawItem as K8sHpaItem).targetMemory)}</span>
    ),
  },
];

interface HpaFormViewProps {
  readonly colorMode: ProfileColorMode;
  readonly hpaName: string;
  readonly setHpaName: (value: string) => void;
  readonly minReplicas: number;
  readonly setMinReplicas: (value: number) => void;
  readonly maxReplicas: number;
  readonly setMaxReplicas: (value: number) => void;
  readonly targetCPU: number;
  readonly setTargetCPU: (value: number) => void;
  readonly targetMemory: number | undefined;
  readonly setTargetMemory: (value: number | undefined) => void;
  readonly onBack: () => void;
}

const HpaFormView: React.FC<HpaFormViewProps> = ({
  colorMode,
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
  onBack,
}) => {
  const inputClass = profileFormInputClass(colorMode, 'focus:ring-2 focus:ring-fuchsia-500/50');

  return (
    <div className="space-y-4">
      <ProfileFormBackButton
        noun="HPA"
        accentTextClass="text-fuchsia-400 hover:text-fuchsia-300"
        testId="hpa-header-back-button"
        onBack={onBack}
      />

      {/* HPA Name */}
      <div>
        <label htmlFor="hpa-name-input" className="form-label">
          HPA Name
        </label>
        <input
          id="hpa-name-input"
          type="text"
          value={hpaName}
          onChange={(e) => setHpaName(e.target.value)}
          placeholder="e.g. app-hpa"
          maxLength={63}
          className={inputClass}
        />
      </div>

      {/* Replica Limits */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="hpa-min-replicas" className="form-label">
            Min Replicas
          </label>
          <input
            id="hpa-min-replicas"
            type="number"
            min={1}
            value={minReplicas}
            onChange={(e) => setMinReplicas(Number.parseInt(e.target.value, 10) || 1)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="hpa-max-replicas" className="form-label">
            Max Replicas
          </label>
          <input
            id="hpa-max-replicas"
            type="number"
            min={minReplicas}
            value={maxReplicas}
            onChange={(e) => setMaxReplicas(Number.parseInt(e.target.value, 10) || 10)}
            className={inputClass}
          />
        </div>
      </div>

      {/* Target CPU & Memory Thresholds */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="hpa-target-cpu" className="form-label">
            Target CPU Utilization (%)
          </label>
          <input
            id="hpa-target-cpu"
            type="number"
            min={1}
            max={100}
            value={targetCPU}
            onChange={(e) => setTargetCPU(Number.parseInt(e.target.value, 10) || HPA_DEFAULT_TARGET_CPU)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="hpa-target-memory" className="form-label">
            Target Memory Utilization (%) (Optional)
          </label>
          <input
            id="hpa-target-memory"
            type="number"
            min={1}
            max={100}
            value={targetMemory ?? ''}
            onChange={(e) => {
              const val = e.target.value;
              setTargetMemory(val === '' ? undefined : Number.parseInt(val, 10));
            }}
            placeholder="e.g. 80"
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
};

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
