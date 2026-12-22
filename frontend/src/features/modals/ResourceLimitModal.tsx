import React, { useEffect, useMemo, useState } from 'react';
import { Gauge } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { RecordedProfileList } from '@/features/workload/RecordedProfileList';
import { K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { getPodQoSClass } from '@/lib/utils';
import { useResourceLimitModal } from './useResourceLimitModal';
import { extractAllOverviewItems } from '@/features/workload/attachedResourceOverviewHelpers';
import {
  deleteResourceLimitLibraryItem,
  duplicateResourceLimitLibraryItem,
} from '@/features/workload/resourceLimitItemActions';
import { ResourceLimitFormView } from './resourceLimitFormView';
import {
  RESOURCE_LIMIT_DETAIL_COLUMNS,
  ResourceLimitFooter,
  type ModalMode,
} from './resourceLimitModalParts';

interface ResourceLimitModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialResourceLimit?: K8sResourceLimitItem | null;
  readonly onSave: (resourceLimitItem: K8sResourceLimitItem) => void;
  readonly saveLabel?: string;
  readonly initialViewMode?: ModalMode;
}

/**
 * Modal for creating/editing a ResourceLimit item (cpu/memory/QoS limits) for a target node.
 *
 * @param props - `ResourceLimitModalProps` (isOpen, onClose, targetNodeId, targetNodeLabel, initialResourceLimit?, onSave).
 * @returns Modal JSX.
 */
export const ResourceLimitModal: React.FC<ResourceLimitModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialResourceLimit,
  onSave,
  saveLabel,
  initialViewMode = 'form',
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);
  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const [mode, setMode] = useState<ModalMode>('form');
  const [search, setSearch] = useState('');

  const {
    name,
    setName,
    cpuRequest,
    setCpuRequest,
    cpuLimit,
    setCpuLimit,
    memoryRequest,
    setMemoryRequest,
    memoryLimit,
    setMemoryLimit,
    isCpuRequestOptionDisabled,
    isMemoryRequestOptionDisabled,
    isCpuInvalid,
    isMemoryInvalid,
    isFormInvalid,
    parsedCpuReq,
    parsedCpuLim,
    parsedMemReq,
    parsedMemLim,
    handleSave,
    loadResourceLimit,
    editingItemId,
  } = useResourceLimitModal(isOpen, targetNodeId, initialResourceLimit, onSave, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setMode(initialResourceLimit ? 'form' : initialViewMode);
  }, [isOpen, initialResourceLimit, initialViewMode]);

  const currentProfileName = getActiveProfileName(currentProject);
  const overviewItems = useMemo(
    () => extractAllOverviewItems(nodes, 'ResourceLimit', savedResourceLimits, currentProfileName),
    [nodes, savedResourceLimits, currentProfileName]
  );

  const handleNewProfile = () => {
    loadResourceLimit(null);
    setMode('form');
  };
  const handleSelectProfile = (item: K8sResourceLimitItem) => {
    loadResourceLimit(item);
    setMode('form');
  };
  const handleReuseProfile = (item: K8sResourceLimitItem) => {
    onSave(item);
    onClose();
  };

  const qosClass = getPodQoSClass({ cpuRequest, cpuLimit, memoryRequest, memoryLimit });
  const qosBadgeStyles = {
    Guaranteed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    Burstable: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    BestEffort: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  }[qosClass];

  if (!isOpen) return null;

  const isListView = mode === 'list';
  const formTitle = editingItemId ? 'Edit Resource Limit' : 'Attach Resource Limit';
  const formSubtitle = targetNodeLabel
    ? `Target card: ${targetNodeLabel}`
    : 'Configure CPU and Memory limits/requests';
  const modalTitle = isListView ? 'Resource Limit List' : formTitle;
  const modalSubtitle = isListView ? 'Reuse recorded profiles across canvases' : formSubtitle;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      icon={Gauge}
      iconColorClass="text-purple-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={(
        <ResourceLimitFooter
          mode={mode}
          colorMode={colorMode}
          isFormInvalid={isFormInvalid}
          editingItemId={editingItemId}
          saveLabel={saveLabel}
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
          accent="purple"
          icon={Gauge}
          emptyText='No recorded resource limits yet. Click "+ New Resource Limit" to create one.'
          detailColumns={RESOURCE_LIMIT_DETAIL_COLUMNS}
          onReuse={(row) => handleReuseProfile(row.rawItem as K8sResourceLimitItem)}
          onEdit={(row) => handleSelectProfile(row.rawItem as K8sResourceLimitItem)}
          onDuplicate={(row) => duplicateResourceLimitLibraryItem(row.id)}
          onDelete={(row) => deleteResourceLimitLibraryItem(row.id, row.name)}
        />
      )}

      {!isListView && (
        <ResourceLimitFormView
          colorMode={colorMode}
          name={name}
          setName={setName}
          cpuRequest={cpuRequest}
          setCpuRequest={setCpuRequest}
          cpuLimit={cpuLimit}
          setCpuLimit={setCpuLimit}
          memoryRequest={memoryRequest}
          setMemoryRequest={setMemoryRequest}
          memoryLimit={memoryLimit}
          setMemoryLimit={setMemoryLimit}
          isCpuRequestOptionDisabled={isCpuRequestOptionDisabled}
          isMemoryRequestOptionDisabled={isMemoryRequestOptionDisabled}
          isCpuInvalid={isCpuInvalid}
          isMemoryInvalid={isMemoryInvalid}
          parsedCpuReq={parsedCpuReq}
          parsedCpuLim={parsedCpuLim}
          parsedMemReq={parsedMemReq}
          parsedMemLim={parsedMemLim}
          qosClass={qosClass}
          qosBadgeStyle={qosBadgeStyles}
          onBack={() => setMode('list')}
        />
      )}
    </Modal>
  );
};
