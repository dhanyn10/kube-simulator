import React from 'react';
import { Gauge, AlertTriangle, ArrowLeft } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { SelectorGroup } from '@/features/ui/SelectorGroup';
import { ResourceRangeBar } from '@/features/ui/ResourceRangeBar';
import { CPU_OPTIONS, MEMORY_OPTIONS } from '@/constants/config';

export type ColorMode = 'dark' | 'light';

export interface ResourceLimitFormViewProps {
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

export const ResourceLimitFormView: React.FC<ResourceLimitFormViewProps> = (props) => {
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
          className={classNames(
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
          className={classNames(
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
