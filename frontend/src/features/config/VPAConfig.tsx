import React from 'react';
import { ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { K8sNodeData, VpaUpdateMode } from '@/types';
import { ConfigLabel } from '@/features/ui/ConfigFieldControls';
import { SelectorGroup } from '@/features/ui/SelectorGroup';
import { findConnectedScaleWorkloadFromArrays } from '@/domain/k8s/autoscalerWorkloadHelpers';
import { useNodeRuntime } from '@/hooks/useNodeRuntime';

interface VPAConfigProps {
  selectedNode: any;
  performUpdate: (updates: any) => void;
}

const UPDATE_MODE_OPTIONS: Array<{ label: string; value: VpaUpdateMode }> = [
  { label: 'Off', value: 'Off' },
  { label: 'Initial', value: 'Initial' },
  { label: 'Recreate', value: 'Recreate' },
  { label: 'Auto', value: 'Auto' },
];

const RECOMMENDATION_HINTS: Record<VpaUpdateMode, string> = {
  Off: 'Recommendation only — pod requests are not changed.',
  Initial: 'Applied once to workload requests on initial pod creation.',
  Recreate: 'Simulation applies recommendations by updating workload requests.',
  Auto: 'Simulation continuously applies recommendations to workload requests.',
};

/**
 * Right-sidebar configuration for a standalone VPA node: shows the connected
 * workload, lets the user pick `updateMode`, and reminds that the VPA CRDs must
 * exist on the target cluster before the manifest can be applied.
 */
export const VPAConfig: React.FC<VPAConfigProps> = ({ selectedNode, performUpdate }) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const data = selectedNode.data as K8sNodeData;

  const targetWorkload = findConnectedScaleWorkloadFromArrays(nodes, edges, selectedNode.id) || null;
  const targetData = targetWorkload?.data as K8sNodeData | undefined;
  const targetRuntime = useNodeRuntime(targetWorkload?.id);
  const recommendedCpu = targetRuntime?.vpaRecommendedCpu ?? targetData?.vpaRecommendedCpu;
  const recommendedMemory = targetRuntime?.vpaRecommendedMemory ?? targetData?.vpaRecommendedMemory;
  const sampleCount = targetRuntime?.vpaSampleCount ?? targetData?.vpaSampleCount;

  const status = targetWorkload
    ? {
        container: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500',
        dot: 'bg-emerald-500',
        text: `TARGETS ${String(targetWorkload.data?.label || targetWorkload.id).toUpperCase()}`,
      }
    : {
        container: 'bg-slate-500/10 border-slate-500/30 text-slate-500',
        dot: 'bg-slate-500',
        text: 'NOT CONNECTED',
      };

  const updateMode: VpaUpdateMode = data.updateMode || 'Off';

  return (
    <div className="space-y-4">
      <div className={classNames('p-2 rounded border flex items-center gap-2', status.container)}>
        <div className={classNames('w-2 h-2 rounded-full animate-pulse', status.dot)} />
        <span className="text-[10px] font-bold">{status.text}</span>
      </div>

      <div className="space-y-2">
        <ConfigLabel className="text-[8px] font-normal opacity-70 uppercase tracking-wider">
          Update Mode
        </ConfigLabel>
        <SelectorGroup
          options={UPDATE_MODE_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
          currentValue={updateMode}
          onSelect={(val) => performUpdate({ updateMode: val as VpaUpdateMode })}
          colorMode={colorMode}
          activeColorClass="bg-emerald-600 border-emerald-600 text-white"
        />
      </div>

      {targetWorkload && (
        <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
            Recommendation (simulation)
          </span>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-emerald-300">
            <span>CPU: {recommendedCpu || '—'}</span>
            <span>Mem: {recommendedMemory || '—'}</span>
          </div>
          <p className="text-[9px] leading-relaxed text-slate-500">
            Samples: {sampleCount ?? 0}. {RECOMMENDATION_HINTS[updateMode]}
          </p>
        </div>
      )}

      <div className="p-2.5 bg-sky-500/10 border border-sky-500/20 rounded text-[9px] text-sky-500 leading-relaxed">
        <p className="flex items-center gap-1.5 font-bold mb-1">
          <ArrowsFromAxisVerticalIcon size={11} /> Requires VPA CRDs
        </p>
        <p>
          VerticalPodAutoscaler is a CRD add-on. Install the vertical-pod-autoscaler
          CRDs and controllers on your cluster before applying this manifest.
        </p>
      </div>
    </div>
  );
};
