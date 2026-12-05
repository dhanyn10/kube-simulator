import React, { useEffect, useMemo, useState } from 'react';
import { Gauge, AlertTriangle, ArrowLeft, Search, Link2, Pencil, Copy, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { cn, getPodQoSClass } from '@/lib/utils';
import { normalizeResourceLimitItem } from '@/lib/resourceLimitItems';
import { SelectorGroup } from '@/components/UI/SelectorGroup';
import { ResourceRangeBar } from '@/components/UI/ResourceRangeBar';
import { useResourceLimitModal } from '@/activities/modals/useResourceLimitModal';
import {
  extractAllOverviewItems,
  type OverviewItem,
} from '@/activities/modals/attachedResourceOverviewHelpers';
import {
  deleteResourceLimitLibraryItem,
  duplicateResourceLimitLibraryItem,
} from '@/activities/config/resourceLimitItemActions';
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

interface ResourceLimitListViewProps {
  readonly colorMode: ColorMode;
  readonly rows: OverviewItem[];
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly activeProfileId?: string;
  readonly onReuse: (item: K8sResourceLimitItem) => void;
  readonly onEdit: (item: K8sResourceLimitItem) => void;
}

const matchesSearch = (row: OverviewItem, term: string): boolean =>
  row.name.toLowerCase().includes(term) ||
  (row.profileName ?? '').toLowerCase().includes(term) ||
  row.ownerNode.label.toLowerCase().includes(term) ||
  row.ownerNode.type.toLowerCase().includes(term);

const ResourceLimitRowActions: React.FC<{
  readonly item: K8sResourceLimitItem;
  readonly onReuse: (item: K8sResourceLimitItem) => void;
  readonly onEdit: (item: K8sResourceLimitItem) => void;
}> = ({ item, onReuse, onEdit }) => (
  <div className="flex items-center justify-end gap-1">
    <button
      type="button"
      onClick={() => onReuse(item)}
      title="Reuse this recorded profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
    >
      <Link2 size={13} />
    </button>
    <button
      type="button"
      onClick={() => onEdit(item)}
      title="Edit this recorded profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
    >
      <Pencil size={13} />
    </button>
    <button
      type="button"
      onClick={() => duplicateResourceLimitLibraryItem(item.id)}
      title="Duplicate profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors cursor-pointer"
    >
      <Copy size={13} />
    </button>
    <button
      type="button"
      onClick={() => deleteResourceLimitLibraryItem(item.id, item.name)}
      title="Delete from recorded profiles"
      className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
    >
      <Trash2 size={13} />
    </button>
  </div>
);

const ResourceLimitTableRow: React.FC<{
  readonly row: OverviewItem;
  readonly colorMode: ColorMode;
  readonly isActive: boolean;
  readonly onReuse: (item: K8sResourceLimitItem) => void;
  readonly onEdit: (item: K8sResourceLimitItem) => void;
}> = ({ row, colorMode, isActive, onReuse, onEdit }) => {
  const item = row.rawItem as K8sResourceLimitItem;
  const normalized = normalizeResourceLimitItem(item);
  const qos = getPodQoSClass({
    cpuRequest: normalized.cpuRequest,
    cpuLimit: normalized.cpuLimit,
    memoryRequest: normalized.memoryRequest,
    memoryLimit: normalized.memoryLimit,
  });

  return (
    <tr
      key={`res-limit-row-${row.ownerNode.id}-${row.id}`}
      className={cn(
        'group transition-colors',
        colorMode === 'dark' ? 'hover:bg-slate-900/60' : 'hover:bg-slate-50',
        isActive && (colorMode === 'dark' ? 'bg-purple-500/5' : 'bg-purple-50/60')
      )}
    >
      <td className="py-2 px-3">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-purple-400 truncate max-w-[140px]">{normalized.name}</span>
          {isActive && (
            <span className="text-[9px] badge-chip uppercase border-purple-500/30 text-purple-300">Active</span>
          )}
        </div>
      </td>
      <td className={cn('py-2 px-3 max-w-[150px] truncate', colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
        {row.profileName || '—'}
      </td>
      <td className="py-2 px-3">
        <div className="flex items-center gap-1.5">
          <span className={cn('truncate max-w-[130px]', colorMode === 'dark' ? 'text-slate-300' : 'text-slate-700')}>
            {row.ownerNode.label}
          </span>
          <span className="text-[9px] badge-chip font-medium border-purple-500/30 text-purple-300">
            {row.ownerNode.type}
          </span>
        </div>
      </td>
      <td className="py-2 px-3 font-mono whitespace-nowrap">
        {normalized.cpuRequest || '-'} / {normalized.cpuLimit || '-'}
      </td>
      <td className="py-2 px-3 font-mono whitespace-nowrap">
        {normalized.memoryRequest || '-'} / {normalized.memoryLimit || '-'}
      </td>
      <td className="py-2 px-3">
        <span className="text-[9px] badge-chip uppercase font-semibold border-purple-500/30 text-purple-300">
          {qos}
        </span>
      </td>
      <td className={cn(
        'py-2 px-3 sticky right-0 z-10 border-l transition-colors',
        colorMode === 'dark'
          ? 'bg-slate-950 border-slate-800 group-hover:bg-slate-900'
          : 'bg-white border-slate-200 group-hover:bg-slate-50'
      )}>
        <ResourceLimitRowActions item={item} onReuse={onReuse} onEdit={onEdit} />
      </td>
    </tr>
  );
};

const ResourceLimitListView: React.FC<ResourceLimitListViewProps> = ({
  colorMode,
  rows,
  search,
  onSearchChange,
  activeProfileId,
  onReuse,
  onEdit,
}) => {
  const searchTerm = search.trim().toLowerCase();
  const filteredRows = useMemo(
    () => (searchTerm ? rows.filter((row) => matchesSearch(row, searchTerm)) : rows),
    [rows, searchTerm]
  );

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={14} className="search-input-icon" />
        <input
          type="text"
          placeholder="Search by profile, canvas, or target element..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className={cn(
            'w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border outline-none transition-colors',
            colorMode === 'dark'
              ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500 focus:border-purple-500'
              : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-purple-500'
          )}
        />
      </div>

      {filteredRows.length === 0 ? (
        <div className="text-center py-10 px-4">
          <Gauge size={32} className="mx-auto mb-2 opacity-30 text-purple-400" />
          <p className="text-xs text-slate-400 font-medium">
            No recorded resource limits yet. Click &quot;+ New Resource Limit&quot; to create one.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border max-h-[52vh] overflow-auto custom-scrollbar">
          <table className="w-full min-w-[760px] text-left border-collapse text-xs">
            <thead className={cn(
              'sticky top-0 z-10',
              colorMode === 'dark' ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'
            )}>
              <tr>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Profile</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Canvas Location</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Target Element</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">CPU</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Memory</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">QoS</th>
                <th className={cn(
                  'py-2 px-3 font-semibold text-right whitespace-nowrap sticky right-0 z-20 border-l',
                  colorMode === 'dark'
                    ? 'bg-slate-900 border-slate-800'
                    : 'bg-slate-100 border-slate-200'
                )}>Actions</th>
              </tr>
            </thead>
            <tbody className={colorMode === 'dark' ? 'divide-y divide-slate-800/60' : 'divide-y divide-slate-200'}>
              {filteredRows.map((row: OverviewItem) => (
                <ResourceLimitTableRow
                  key={`res-limit-row-${row.ownerNode.id}-${row.id}`}
                  row={row}
                  colorMode={colorMode}
                  isActive={(row.rawItem as K8sResourceLimitItem).id === activeProfileId}
                  onReuse={onReuse}
                  onEdit={onEdit}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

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
        <ResourceLimitListView
          colorMode={colorMode}
          rows={overviewItems}
          search={search}
          onSearchChange={setSearch}
          activeProfileId={editingItemId}
          onReuse={handleReuseProfile}
          onEdit={handleSelectProfile}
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
