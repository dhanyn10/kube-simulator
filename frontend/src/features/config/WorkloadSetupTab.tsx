import React from 'react';
import { Box, Info, Layers, RotateCcw, Server, Terminal, Type } from 'lucide-react';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { ConfigSection, NumberStepper } from '@/features/ui/ConfigSectionControls';
import { ConfigLabel } from '@/features/ui/ConfigFieldControls';
import { NodeNameInput } from './NodeConfig';
import { SelectorGroup } from '@/features/ui/SelectorGroup';
import { ImageDropdown } from '@/features/ui/ImageDropdown';
import { useWorkloadConfigHandler } from './useWorkloadConfig';

const WORKLOAD_TYPES = [
  { id: 'Deployment', label: 'Deployment' },
  { id: 'StatefulSet', label: 'StatefulSet' },
] as const;

const RESTART_POLICIES = [
  { id: 'Always', label: 'Always' },
  { id: 'OnFailure', label: 'On Failure' },
  { id: 'Never', label: 'Never' },
] as const;

interface WorkloadModalRestartPolicySectionProps {
  readonly controller: any;
  readonly isDark: boolean;
  readonly colorMode: 'dark' | 'light';
  readonly updateNodeData: (id: string, data: any) => void;
}

const WorkloadModalRestartPolicySection: React.FC<WorkloadModalRestartPolicySectionProps> = ({
  controller,
  isDark,
  colorMode,
  updateNodeData,
}) => {
  const isControllerWorkload = Boolean(
    controller.type === 'Deployment' ||
    controller.type === 'StatefulSet' ||
    controller.type === 'ReplicaSet' ||
    (controller.data?.replicas && controller.data.replicas > 1) ||
    controller.data?.workloadType === 'StatefulSet'
  );
  const data = controller.data;
  const currentVal = isControllerWorkload ? 'Always' : (data.restartPolicy || 'Always');

  return (
    <ConfigSection title="Restart Policy" icon={RotateCcw}>
      <SelectorGroup
        options={RESTART_POLICIES}
        currentValue={currentVal}
        onSelect={(val) => {
          updateNodeData(controller.id, { restartPolicy: val });
        }}
        disabledOption={(val) => isControllerWorkload && val !== 'Always'}
        colorMode={colorMode}
      />
      {isControllerWorkload && (
        <div
          data-testid="controller-restart-policy-hint"
          className={classNames(
            "text-[10px] mt-1.5 px-2 py-1 rounded border flex items-center gap-1.5",
            isDark
              ? "bg-blue-950/40 border-blue-800/60 text-blue-300"
              : "bg-blue-50 border-blue-200 text-blue-700"
          )}
        >
          <Info size={12} className="shrink-0 text-blue-400" />
          <span>Controllers require restartPolicy: Always</span>
        </div>
      )}
    </ConfigSection>
  );
};

interface WorkloadSetupTabProps {
  readonly controller: any;
  readonly colorMode: 'dark' | 'light';
  readonly onOpenLogs: () => void;
}

export const WorkloadSetupTab: React.FC<WorkloadSetupTabProps> = ({
  controller,
  colorMode,
  onOpenLogs,
}) => {
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const { replicaValue, updateReplicas, hpaInfo } = useWorkloadConfigHandler(controller);
  const data = controller.data;
  const isDark = colorMode === 'dark';

  return (
    <div className="space-y-4 pr-1">
      {/* Workload Name */}
      <div className="space-y-1.5">
        <ConfigLabel>
          <Type size={10} /> Workload Name
        </ConfigLabel>
        <NodeNameInput
          nodeId={controller.id}
          value={data.label || ''}
          placeholder="workload-name"
          colorMode={colorMode}
          className="font-mono w-full"
          onUpdate={(newLabel) => updateNodeData(controller.id, { label: newLabel })}
        />
      </div>

      {/* Workload Type Selector */}
      <ConfigSection title="Workload Type" icon={Server}>
        <SelectorGroup
          options={WORKLOAD_TYPES}
          currentValue={data.workloadType || (controller.type === 'StatefulSet' ? 'StatefulSet' : 'Deployment')}
          onSelect={(val) => updateNodeData(controller.id, { workloadType: val as 'Deployment' | 'StatefulSet' | 'ReplicaSet' })}
          colorMode={colorMode}
        />
      </ConfigSection>

      {/* Replicas Configuration */}
      <ConfigSection title="Replicas Count" icon={Layers}>
        <div className="relative">
          <NumberStepper
            value={replicaValue}
            onChange={updateReplicas}
            colorMode={colorMode}
            disabled={hpaInfo.isControlled}
          />
        </div>
      </ConfigSection>

      {/* Container Image */}
      <ConfigSection title="Container Image" icon={Box}>
        <ImageDropdown
          value={data.image || ''}
          onChange={(val) =>
            updateNodeData(controller.id, { image: val, status: 'ready' })
          }
          colorMode={colorMode}
        />
      </ConfigSection>

      {/* Restart Policy */}
      {controller.type === 'Pod' && (
        <WorkloadModalRestartPolicySection
          controller={controller}
          isDark={isDark}
          colorMode={colorMode}
          updateNodeData={updateNodeData}
        />
      )}

      {/* View Logs button */}
      <button
        type="button"
        onClick={onOpenLogs}
        className={classNames(
          "w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-bold transition-all border shadow-sm mt-3",
          isDark
            ? "bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700 hover:text-emerald-300"
            : "bg-slate-100 border-slate-200 text-emerald-600 hover:bg-slate-200 hover:text-emerald-700"
        )}
      >
        <Terminal size={13} />
        View Logs (kubectl logs)
      </button>
    </div>
  );
};
