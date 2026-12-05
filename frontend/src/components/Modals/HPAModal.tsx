import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, Search, Link2, Pencil, Copy, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { K8sHpaItem } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { cn } from '@/lib/utils';
import { useHpaModal } from '@/activities/modals';
import {
  extractAllOverviewItems,
  type OverviewItem,
} from '@/activities/modals/attachedResourceOverviewHelpers';
import {
  deleteHpaLibraryItem,
  duplicateHpaLibraryItem,
} from '@/activities/config/hpaItemActions';

type ColorMode = 'dark' | 'light';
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

const matchesSearch = (row: OverviewItem, term: string): boolean =>
  row.name.toLowerCase().includes(term) ||
  (row.profileName ?? '').toLowerCase().includes(term) ||
  row.ownerNode.label.toLowerCase().includes(term) ||
  row.ownerNode.type.toLowerCase().includes(term);

const formatMemoryTarget = (value: number | undefined): string =>
  value ? `${value}%` : '—';

const HpaRowActions: React.FC<{
  readonly item: K8sHpaItem;
  readonly onReuse: (item: K8sHpaItem) => void;
  readonly onEdit: (item: K8sHpaItem) => void;
}> = ({ item, onReuse, onEdit }) => (
  <div className="flex items-center justify-end gap-1">
    <button
      type="button"
      onClick={() => onReuse(item)}
      title="Reuse this recorded profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-fuchsia-300 hover:bg-fuchsia-500/10 transition-colors cursor-pointer"
    >
      <Link2 size={13} />
    </button>
    <button
      type="button"
      onClick={() => onEdit(item)}
      title="Edit this recorded profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-fuchsia-300 hover:bg-fuchsia-500/10 transition-colors cursor-pointer"
    >
      <Pencil size={13} />
    </button>
    <button
      type="button"
      onClick={() => duplicateHpaLibraryItem(item.id)}
      title="Duplicate profile"
      className="p-1.5 rounded-lg text-slate-400 hover:text-fuchsia-300 hover:bg-fuchsia-500/10 transition-colors cursor-pointer"
    >
      <Copy size={13} />
    </button>
    <button
      type="button"
      onClick={() => deleteHpaLibraryItem(item.id, item.name)}
      title="Delete from recorded profiles"
      className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
    >
      <Trash2 size={13} />
    </button>
  </div>
);

const HpaTableRow: React.FC<{
  readonly row: OverviewItem;
  readonly colorMode: ColorMode;
  readonly isActive: boolean;
  readonly onReuse: (item: K8sHpaItem) => void;
  readonly onEdit: (item: K8sHpaItem) => void;
}> = ({ row, colorMode, isActive, onReuse, onEdit }) => {
  const item = row.rawItem as K8sHpaItem;

  return (
    <tr
      key={`hpa-row-${row.ownerNode.id}-${row.id}`}
      className={cn(
        'group transition-colors',
        colorMode === 'dark' ? 'hover:bg-slate-900/60' : 'hover:bg-slate-50',
        isActive && (colorMode === 'dark' ? 'bg-fuchsia-500/5' : 'bg-fuchsia-50/60')
      )}
    >
      <td className="py-2 px-3">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-fuchsia-400 truncate max-w-[140px]">{item.name}</span>
          {isActive && (
            <span className="text-[9px] badge-chip uppercase border-fuchsia-500/30 text-fuchsia-300">Active</span>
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
          <span className="text-[9px] badge-chip font-medium border-fuchsia-500/30 text-fuchsia-300">
            {row.ownerNode.type}
          </span>
        </div>
      </td>
      <td className="py-2 px-3 font-mono whitespace-nowrap">
        {item.minReplicas} - {item.maxReplicas}
      </td>
      <td className="py-2 px-3 font-mono whitespace-nowrap">{item.targetCPU}%</td>
      <td className="py-2 px-3 font-mono whitespace-nowrap">{formatMemoryTarget(item.targetMemory)}</td>
      <td className={cn(
        'py-2 px-3 sticky right-0 z-10 border-l transition-colors',
        colorMode === 'dark'
          ? 'bg-slate-950 border-slate-800 group-hover:bg-slate-900'
          : 'bg-white border-slate-200 group-hover:bg-slate-50'
      )}>
        <HpaRowActions item={item} onReuse={onReuse} onEdit={onEdit} />
      </td>
    </tr>
  );
};

interface HpaListViewProps {
  readonly colorMode: ColorMode;
  readonly rows: OverviewItem[];
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly activeProfileId?: string;
  readonly onReuse: (item: K8sHpaItem) => void;
  readonly onEdit: (item: K8sHpaItem) => void;
}

const HpaListView: React.FC<HpaListViewProps> = ({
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
              ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500 focus:border-fuchsia-500'
              : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-fuchsia-500'
          )}
        />
      </div>

      {filteredRows.length === 0 ? (
        <div className="text-center py-10 px-4">
          <Activity size={32} className="mx-auto mb-2 opacity-30 text-fuchsia-400" />
          <p className="text-xs text-slate-400 font-medium">
            No recorded HPA profiles yet. Click &quot;+ New HPA&quot; to create one.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border max-h-[50vh] overflow-auto custom-scrollbar">
          <table className="w-full min-w-[820px] text-left border-collapse text-xs">
            <thead className={cn(
              'sticky top-0 z-10',
              colorMode === 'dark' ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'
            )}>
              <tr>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Profile</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Canvas Location</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Target Element</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Replicas</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Target CPU</th>
                <th className="py-2 px-3 font-semibold whitespace-nowrap">Target Memory</th>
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
                <HpaTableRow
                  key={`hpa-row-${row.ownerNode.id}-${row.id}`}
                  row={row}
                  colorMode={colorMode}
                  isActive={(row.rawItem as K8sHpaItem).id === activeProfileId}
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

interface HpaFormViewProps {
  readonly colorMode: ColorMode;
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
  const inputClass = cn(
    'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-fuchsia-500/50 transition-all',
    colorMode === 'dark'
      ? 'bg-slate-950 border-slate-800 text-slate-100'
      : 'bg-slate-50 border-slate-300 text-slate-900'
  );

  return (
    <div className="space-y-4">
      <div className="section-header-bordered">
        <button
          type="button"
          data-testid="hpa-header-back-button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs text-fuchsia-400 hover:text-fuchsia-300 font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft size={13} />
          <span>Back to HPA list</span>
        </button>
      </div>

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
            onChange={(e) => setTargetCPU(Number.parseInt(e.target.value, 10) || 80)}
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

const HpaFooter: React.FC<{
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
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-md transition-all cursor-pointer"
        >
          + New HPA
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
        className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-md transition-all"
      >
        {hasExistingProfile ? 'Update HPA' : 'Attach HPA'}
      </button>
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
  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const [mode, setMode] = useState<ModalMode>('form');
  const [search, setSearch] = useState('');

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

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setMode(initialHpa ? 'form' : initialViewMode);
  }, [isOpen, initialHpa, initialViewMode]);

  const currentProfileName = getActiveProfileName(currentProject);
  const overviewItems = useMemo(
    () => extractAllOverviewItems(nodes, 'HPA', savedHpas, currentProfileName),
    [nodes, savedHpas, currentProfileName]
  );

  const handleNewProfile = () => {
    loadHpa(null);
    setMode('form');
  };
  const handleSelectProfile = (item: K8sHpaItem) => {
    loadHpa(item);
    setMode('form');
  };
  const handleReuseProfile = (item: K8sHpaItem) => {
    onSave(item);
    onClose();
  };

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
      icon={Activity}
      iconColorClass="text-fuchsia-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[72vh]"
      footer={(
        <HpaFooter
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
        <HpaListView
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
