import React from 'react';
import { classNames, getPodQoSClass } from '@/lib/utils';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';
import { K8sResourceType } from '@/types';

const ConfigMapDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => {
  const dataList = Array.isArray(item.configData) ? item.configData : [];
  if (dataList.length === 0) {
    return <span className="text-[10px] text-slate-500 italic">No variables defined</span>;
  }
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {dataList.slice(0, 5).map((entry, idx) => (
        <span
          key={`cm-var-${entry.key}-${idx}`}
          className={classNames(
            "inline-flex items-center text-[10px] font-mono badge-chip max-w-[200px] truncate",
            isDark
              ? "bg-teal-500/10 text-teal-300 border-teal-500/20"
              : "bg-teal-50 text-teal-700 border-teal-200"
          )}
        >
          <span className={classNames("font-semibold mr-1", isDark ? "text-teal-400" : "text-teal-600")}>{entry.key}:</span>
          <span className={classNames("truncate", isDark ? "text-slate-300" : "text-slate-700")}>{String(entry.value)}</span>
        </span>
      ))}
      {dataList.length > 5 && (
        <span className="text-[9px] text-slate-500 italic self-center">
          +{dataList.length - 5} more
        </span>
      )}
    </div>
  );
};

const SecretDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => {
  const dataList = Array.isArray(item.secretData) ? item.secretData : [];
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      <span className={classNames(
        "text-[9px] uppercase font-bold tracking-wider badge-chip",
        isDark
          ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
          : "bg-amber-50 text-amber-700 border-amber-200"
      )}>
        {item.type || 'Opaque'}
      </span>
      {dataList.map((entry, idx) => (
        <span
          key={`sec-key-${entry.key}-${idx}`}
          className={classNames(
            "text-[10px] font-mono badge-chip",
            isDark
              ? "bg-slate-800 text-slate-300 border-slate-700"
              : "bg-slate-100 text-slate-700 border-slate-200"
          )}
        >
          {entry.key}
        </span>
      ))}
      {dataList.length === 0 && (
        <span className="text-[10px] text-slate-500 italic">No secret keys</span>
      )}
    </div>
  );
};

const RoleDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => {
  const rules = Array.isArray(item.rules) ? item.rules : [];
  const assignedUsers = Array.isArray(item.assignedUsers) ? item.assignedUsers : [];
  return (
    <div className="space-y-0.5 mt-1 text-[11px] font-mono">
      <div className={isDark ? "text-slate-400" : "text-slate-600"}>
        {rules.length > 0 ? (
          <span>
            {rules.length} rule{rules.length > 1 ? 's' : ''} (
            {rules.map((r: any) => (r.resources || []).join(', ')).join('; ')})
          </span>
        ) : (
          <span className="italic text-slate-500">No rules</span>
        )}
      </div>
      {assignedUsers.length > 0 && (
        <div className={classNames("text-[10px] font-sans", isDark ? "text-emerald-400" : "text-emerald-600")}>
          Bound Users: {assignedUsers.join(', ')}
        </div>
      )}
    </div>
  );
};

const HpaDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => (
  <div className={classNames("flex items-center gap-2 mt-1 text-[11px] font-mono", isDark ? "text-purple-300" : "text-purple-700")}>
    <span className={classNames("badge-chip", isDark ? "bg-purple-500/10 border-purple-500/20" : "bg-purple-50 border-purple-200")}>
      Min: {item.minReplicas ?? HPA_DEFAULT_MIN_REPLICAS}
    </span>
    <span className={classNames("badge-chip", isDark ? "bg-purple-500/10 border-purple-500/20" : "bg-purple-50 border-purple-200")}>
      Max: {item.maxReplicas ?? HPA_DEFAULT_MAX_REPLICAS}
    </span>
    <span className={classNames("badge-chip", isDark ? "bg-purple-500/10 border-purple-500/20" : "bg-purple-50 border-purple-200")}>
      Target CPU: {item.targetCPU ?? HPA_DEFAULT_TARGET_CPU}%
    </span>
  </div>
);

const VpaDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => (
  <div className={classNames("flex items-center gap-2 mt-1 text-[11px] font-mono", isDark ? "text-emerald-300" : "text-emerald-700")}>
    <span className={classNames("badge-chip", isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200")}>
      Update mode: {item.updateMode || 'Off'}
    </span>
  </div>
);

const ResourceLimitDetails: React.FC<{ readonly item: any; readonly isDark: boolean }> = ({ item, isDark }) => {
  const reqCpu = item.cpuRequest || item.requestCpu || 'none';
  const limCpu = item.cpuLimit || item.limitCpu || 'none';
  const reqMem = item.memoryRequest || item.requestMemory || 'none';
  const limMem = item.memoryLimit || item.limitMemory || 'none';
  const qos = getPodQoSClass({
    cpuRequest: item.cpuRequest || item.requestCpu,
    cpuLimit: item.cpuLimit || item.limitCpu,
    memoryRequest: item.memoryRequest || item.requestMemory,
    memoryLimit: item.memoryLimit || item.limitMemory,
  });

  return (
    <div className={classNames("flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono", isDark ? "text-blue-300" : "text-blue-700")}>
      <span className={classNames("badge-chip", isDark ? "bg-blue-500/10 border-blue-500/20" : "bg-blue-50 border-blue-200")}>
        CPU: {reqCpu} req / {limCpu} limit
      </span>
      <span className={classNames("badge-chip", isDark ? "bg-blue-500/10 border-blue-500/20" : "bg-blue-50 border-blue-200")}>
        Mem: {reqMem} req / {limMem} limit
      </span>
      <span className={classNames("text-[9px] badge-chip uppercase font-sans font-semibold", isDark ? "border-purple-500/30 text-purple-300 bg-purple-500/10" : "border-purple-200 text-purple-700 bg-purple-50")}>
        {qos}
      </span>
    </div>
  );
};

export const ItemDetailSection: React.FC<{ readonly type: K8sResourceType; readonly item: any; readonly isDark: boolean }> = ({ type, item, isDark }) => {
  if (type === 'ConfigMap') return <ConfigMapDetails item={item} isDark={isDark} />;
  if (type === 'Secret') return <SecretDetails item={item} isDark={isDark} />;
  if (type === 'Role') return <RoleDetails item={item} isDark={isDark} />;
  if (type === 'HPA') return <HpaDetails item={item} isDark={isDark} />;
  if (type === 'VPA') return <VpaDetails item={item} isDark={isDark} />;
  return <ResourceLimitDetails item={item} isDark={isDark} />;
};
