import React from 'react';
import { Gauge, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import { cn, getPodQoSClass } from '@/lib/utils';
import { SelectorGroup } from '@/components/UI/SelectorGroup';
import { ResourceRangeBar } from '@/components/UI/ResourceRangeBar';
import { useResourceLimitModal } from '@/activities/modals/useResourceLimitModal';
import { CPU_OPTIONS, MEMORY_OPTIONS } from '@/constants/config';

interface ResourceLimitModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialResourceLimit?: K8sResourceLimitItem | null;
  readonly onSave: (resourceLimitItem: K8sResourceLimitItem) => void;
  readonly saveLabel?: string;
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
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);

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
  } = useResourceLimitModal(isOpen, targetNodeId, initialResourceLimit, onSave, onClose);

  const qosClass = getPodQoSClass({ cpuRequest, cpuLimit, memoryRequest, memoryLimit });
  const qosBadgeStyles = {
    Guaranteed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    Burstable: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    BestEffort: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  }[qosClass];

  if (!isOpen) return null;

  const footer = (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className={cn(
          "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border",
          colorMode === 'dark'
            ? "border-slate-700 hover:bg-slate-800 text-slate-300"
            : "border-slate-300 hover:bg-slate-100 text-slate-700"
        )}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={isFormInvalid}
        className={cn(
          "px-4 py-1.5 rounded-lg text-xs font-semibold shadow-md transition-all",
          isFormInvalid
            ? "bg-purple-600/50 text-slate-400 cursor-not-allowed opacity-60"
            : "bg-purple-600 hover:bg-purple-500 text-white cursor-pointer"
        )}
      >
        {saveLabel ?? (initialResourceLimit ? 'Update Resource Limit' : 'Attach Resource Limit')}
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialResourceLimit ? 'Edit Resource Limit' : 'Attach Resource Limit'}
      subtitle={targetNodeLabel ? `Target card: ${targetNodeLabel}` : 'Configure CPU and Memory limits/requests'}
      icon={Gauge}
      iconColorClass="text-purple-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={footer}
    >
      <div className="space-y-4">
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
              "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-purple-500/50 transition-all",
              colorMode === 'dark'
                ? "bg-slate-950 border-slate-800 text-slate-100"
                : "bg-slate-50 border-slate-300 text-slate-900"
            )}
          />
        </div>

        {/* QoS Indicator */}
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/40 border border-slate-700/40 text-xs">
          <span className="text-slate-400 font-medium">Quality of Service (QoS) Class:</span>
          <span
            className={cn(
              'px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider uppercase border',
              qosBadgeStyles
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
    </Modal>
  );
};
