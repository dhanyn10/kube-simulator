import React, { useEffect, useMemo, useState } from 'react';
import { Gauge, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { RecordedProfileList, type ProfileDetailColumn } from '@/features/workload/RecordedProfileList';
import { K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { cn, getPodQoSClass } from '@/lib/utils';
import { normalizeResourceLimitItem } from '@/features/workload/resourceLimitItems';
import { SelectorGroup } from '@/features/ui/SelectorGroup';
import { ResourceRangeBar } from '@/features/ui/ResourceRangeBar';
import { useResourceLimitModal } from './useResourceLimitModal';
import { extractAllOverviewItems } from '@/features/workload/attachedResourceOverviewHelpers';
import {
  deleteResourceLimitLibraryItem,
  duplicateResourceLimitLibraryItem,
} from '@/features/workload/resourceLimitItemActions';
import { CPU_OPTIONS, MEMORY_OPTIONS } from '@/constants/config';

type ColorMode = 'dark' | 'light';
type ModalMode = 'form' | 'list';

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

const RESOURCE_LIMIT_DETAIL_COLUMNS: ProfileDetailColumn[] = [
  {
    key: 'cpu',
    label: 'CPU',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      return <span className="font-mono">{item.cpuRequest || '-'} / {item.cpuLimit || '-'}</span>;
    },
  },
  {
    key: 'memory',
    label: 'Memory',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      return <span className="font-mono">{item.memoryRequest || '-'} / {item.memoryLimit || '-'}</span>;
    },
  },
  {
    key: 'qos',
    label: 'QoS',
    render: (row) => {
      const item = normalizeResourceLimitItem(row.rawItem as K8sResourceLimitItem);
      const qos = getPodQoSClass({
        cpuRequest: item.cpuRequest,
        cpuLimit: item.cpuLimit,
        memoryRequest: item.memoryRequest,
        memoryLimit: item.memoryLimit,
      });
      return (
        <span className="text-[9px] badge-chip uppercase font-semibold border-purple-500/30 text-purple-300">
          {qos}
        </span>
      );
    },
  },
];

interface ResourceLimitFormViewProps {
  readonly colorMode: ColorMode;
  readonly name: string;
  readonly setName: (value: string) => void;
  readonly cpuRequest: string;
  readonly setCpuRequest: (value: string) => void;
  readonly cpuLimit: string;
  readonly setCpuLimit: (value: string) => void;
  readonly memoryRequest: string;
  readonly setMemoryRequest: (value: string) => void;
  readonly memoryLimit: string;
  readonly setMemoryLimit: (value: string) => void;
  readonly isCpuRequestOptionDisabled: (option: string) => boolean;
  readonly isMemoryRequestOptionDisabled: (option: string) => boolean;
  readonly isCpuInvalid: boolean;
  readonly isMemoryInvalid: boolean;
  readonly parsedCpuReq: number;
  readonly parsedCpuLim: number;
  readonly parsedMemReq: number;
  readonly parsedMemLim: number;
  readonly qosClass: string;
  readonly qosBadgeStyle: string;
  readonly onBack: () => void;
}

const ResourceLimitFormView: React.FC<ResourceLimitFormViewProps> = (props) => {
  const {
    colorMode, name, setName, cpuRequest, setCpuRequest, cpuLimit, setCpuLimit,
    memoryRequest, setMemoryRequest, memoryLimit, setMemoryLimit,
    isCpuRequestOptionDisabled, isMemoryRequestOptionDisabled,
    isCpuInvalid, isMemoryInvalid, parsedCpuReq, parsedCpuLim, parsedMemReq, parsedMemLim,
    qosClass, qosBadgeStyle, onBack,
  } = props;

  return (
    <div className="space-y-4">
      <div className="section-header-bordered">
        <button
          type="button"
          data-testid="res-limit-header-back-button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs text-purple-400 hover:text-purple-300 font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft size={13} />
          <span>Back to Resource Limit list</span>
        </button>
      </div>

      {/* Name */}
      <div>
        <label htmlFor="res-limit-name-input" className="form-label">
          Resource Limit Name
        </label>
        <input
          id="res-limit-name-input"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. app-resource-limit"
          maxLength={63}
          className={cn(
            'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-purple-500/50 transition-all',
            colorMode === 'dark'
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : 'bg-slate-50 border-slate-300 text-slate-900'
          )}
        />
      </div>

      {/* QoS Indicator */}
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/40 border border-slate-700/40 text-xs">
        <span className="text-slate-400 font-medium">Quality of Service (QoS) Class:</span>
        <span
          className={cn(
            'px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider uppercase border',
            qosBadgeStyle
          )}
          title={`Kubernetes QoS Class: ${qosClass}`}
        >
          {qosClass}
        </span>
      </div>

      {/* Validation Error Callouts */}
      {isCpuInvalid && (
        <div
          data-testid="cpu-resource-error"
          className="flex items-center gap-2 p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs"
        >
          <AlertTriangle size={15} className="shrink-0 text-rose-400" />
          <span>
            <strong>Invalid CPU Allocation:</strong> CPU Request ({cpuRequest}) must be &le; CPU Limit ({cpuLimit}).
          </span>
        </div>
      )}

      {isMemoryInvalid && (
        <div
          data-testid="memory-resource-error"
          className="flex items-center gap-2 p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs"
        >
          <AlertTriangle size={15} className="shrink-0 text-rose-400" />
          <span>
            <strong>Invalid Memory Allocation:</strong> Memory Request ({memoryRequest}) must be &le; Memory Limit ({memoryLimit}).
          </span>
        </div>
      )}

      {/* CPU Allocation (Limit above Request) with Range */}
      <div className="space-y-3 p-3 rounded-lg border border-slate-700/40 bg-slate-500/5">
        <div className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
          <Gauge size={14} /> CPU Allocation
        </div>
        <div className="space-y-2">
          <div>
            <span className="form-label-sm">CPU Limit</span>
            <SelectorGroup
              options={CPU_OPTIONS}
              currentValue={cpuLimit}
              onSelect={setCpuLimit}
              colorMode={colorMode}
            />
          </div>
          <div>
            <span className="form-label-sm">CPU Request</span>
            <SelectorGroup
              options={CPU_OPTIONS}
              currentValue={cpuRequest}
              onSelect={setCpuRequest}
              colorMode={colorMode}
              disabledOption={isCpuRequestOptionDisabled}
            />
          </div>
          <ResourceRangeBar
            label="CPU"
            unit="m"
            requestStr={cpuRequest}
            limitStr={cpuLimit}
            parsedRequest={parsedCpuReq}
            parsedLimit={parsedCpuLim}
            maxScale={2000}
            colorMode={colorMode}
            formatDisplay={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} Core` : `${Math.round(v)}m`)}
          />
        </div>
      </div>

      {/* Memory Allocation (Limit above Request) with Range */}
      <div className="space-y-3 p-3 rounded-lg border border-slate-700/40 bg-slate-500/5">
        <div className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
          <Gauge size={14} /> Memory Allocation
        </div>
        <div className="space-y-2">
          <div>
            <span className="form-label-sm">Memory Limit</span>
            <SelectorGroup
              options={MEMORY_OPTIONS}
              currentValue={memoryLimit}
              onSelect={setMemoryLimit}
              colorMode={colorMode}
            />
          </div>
          <div>
            <span className="form-label-sm">Memory Request</span>
            <SelectorGroup
              options={MEMORY_OPTIONS}
              currentValue={memoryRequest}
              onSelect={setMemoryRequest}
              colorMode={colorMode}
              disabledOption={isMemoryRequestOptionDisabled}
            />
          </div>
          <ResourceRangeBar
            label="Memory"
            unit="Mi"
            requestStr={memoryRequest}
            limitStr={memoryLimit}
            parsedRequest={parsedMemReq}
            parsedLimit={parsedMemLim}
            maxScale={2048}
            colorMode={colorMode}
            formatDisplay={(v) => (v >= 1024 ? `${(v / 1024).toFixed(1)} Gi` : `${Math.round(v)} Mi`)}
          />
        </div>
      </div>
    </div>
  );
};

const ResourceLimitFooter: React.FC<{
  readonly mode: ModalMode;
  readonly colorMode: ColorMode;
  readonly isFormInvalid: boolean;
  readonly editingItemId?: string;
  readonly saveLabel?: string;
  readonly onNew: () => void;
  readonly onClose: () => void;
  readonly onSave: () => void;
}> = ({ mode, colorMode, isFormInvalid, editingItemId, saveLabel, onNew, onClose, onSave }) => {
  if (mode === 'list') {
    return (
      <div className="flex items-center justify-between w-full">
        <button
          type="button"
          onClick={onNew}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all cursor-pointer"
        >
          + New Resource Limit
        </button>
        <button
          type="button"
          onClick={onClose}
          className={cn(
            'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
            colorMode === 'dark'
              ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
              : 'border-slate-300 hover:bg-slate-100 text-slate-700'
          )}
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className={cn(
          'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
          colorMode === 'dark'
            ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
            : 'border-slate-300 hover:bg-slate-100 text-slate-700'
        )}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isFormInvalid}
        className={cn(
          'px-4 py-1.5 rounded-lg text-xs font-semibold shadow-md transition-all',
          isFormInvalid
            ? 'bg-purple-600/50 text-slate-400 cursor-not-allowed opacity-60'
            : 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
        )}
      >
        {saveLabel ?? (editingItemId ? 'Update Resource Limit' : 'Attach Resource Limit')}
      </button>
    </div>
  );
};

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
