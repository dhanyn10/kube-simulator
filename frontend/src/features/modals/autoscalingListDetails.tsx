import React from 'react';
import { K8sHpaItem, K8sVpaItem } from '@/types';
import {
  getHpaOverrides,
  getVpaOverrides,
  type FieldOverrideInfo,
} from '@/domain/k8s/autoscalingOverrides';

interface ParameterFieldProps {
  readonly label: string;
  readonly value: React.ReactNode;
  readonly override?: FieldOverrideInfo;
}

const ParameterField: React.FC<ParameterFieldProps> = ({ label, value, override }) => {
  const overridden = Boolean(override?.overridden);
  return (
    <span
      className={overridden ? 'line-through decoration-rose-500/80 decoration-2 text-slate-400 cursor-help' : undefined}
      title={overridden ? `overridden by ${override?.overriddenBy}` : undefined}
    >
      {label}: {value}
    </span>
  );
};

interface HpaAttachedDetailsProps {
  readonly hpa: K8sHpaItem;
  readonly hpas: readonly K8sHpaItem[];
}

/** Lists an attached HPA's parameters, striking those overridden by lower profiles. */
export const HpaAttachedDetails: React.FC<HpaAttachedDetailsProps> = ({ hpa, hpas }) => {
  const validItems = hpas.filter(Boolean);
  const index = validItems.findIndex((item) => item === hpa || item.id === hpa.id);
  const overrides = index >= 0 ? getHpaOverrides(validItems)[index] : {};

  return (
    <div className="mono-muted flex flex-wrap gap-x-2">
      <ParameterField label="Min" value={hpa.minReplicas} override={overrides.minReplicas} />
      <ParameterField label="Max" value={hpa.maxReplicas} override={overrides.maxReplicas} />
      <ParameterField label="Target CPU" value={`${hpa.targetCPU}%`} override={overrides.targetCPU} />
      {hpa.targetMemory != null && (
        <ParameterField
          label="Target Mem"
          value={`${hpa.targetMemory}%`}
          override={overrides.targetMemory}
        />
      )}
    </div>
  );
};

interface VpaAttachedDetailsProps {
  readonly vpa: K8sVpaItem;
  readonly vpas: readonly K8sVpaItem[];
}

/** Lists an attached VPA's parameters, striking those overridden by lower profiles. */
export const VpaAttachedDetails: React.FC<VpaAttachedDetailsProps> = ({ vpa, vpas }) => {
  const validItems = vpas.filter(Boolean);
  const index = validItems.findIndex((item) => item === vpa || item.id === vpa.id);
  const overrides = index >= 0 ? getVpaOverrides(validItems)[index] : {};

  return (
    <div className="mono-muted flex flex-wrap gap-x-2">
      <ParameterField label="Update mode" value={vpa.updateMode} override={overrides.updateMode} />
    </div>
  );
};
