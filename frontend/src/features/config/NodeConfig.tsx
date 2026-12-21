import { useState, useEffect } from 'react';
import { useFlowStore } from '@/store';
import { cn, sanitizeSlug } from '@/lib/utils';
import { isDuplicateResourceName, resolveTargetInfo } from '@/store/handlers/nodeUtils';
import { Type, Terminal, Shuffle, AlertCircle } from 'lucide-react';
import { ConfigInput, ConfigLabel } from '@/features/ui/ConfigFieldControls';
import { WorkloadConfig } from './WorkloadConfig';
import { ServiceConfig } from './ServiceConfig';
import { IngressConfig } from './IngressConfig';
import { HPAConfig } from './HPAConfig';
import { VPAConfig } from './VPAConfig';
import { InternetConfig } from './InternetConfig';
import { PVCConfig } from './PVCConfig';
import { DataResourceConfig } from './DataResourceConfig';
import { RoleConfig } from './RoleConfig';
import { RoleSettingsSection } from './RoleSettingsSection';
import { ConfigMapSettingsSection } from './ConfigMapSettingsSection';
import { SecretSettingsSection } from './SecretSettingsSection';
import { HPASettingsSection } from './HPASettingsSection';
import { VPASettingsSection } from './VPASettingsSection';
import { ResourceLimitSettingsSection } from './ResourceLimitSettingsSection';
import { useNodeConfigHandler } from './useNodeConfig';

interface NodeNameInputProps {
  nodeId: string;
  value: string;
  placeholder: string;
  className?: string;
  colorMode: string;
  onUpdate: (val: string) => void;
  targetType?: string;
  targetParentId?: string;
  excludeNodeId?: string;
}

export { resolveTargetInfo };

/**
 * Renders a node name input bound to the canvas node id (via `updateNodeData`),
 * with optional target/exclude scope props used by name-uniqueness validation.
 *
 * @param props - `NodeNameInputProps` (nodeId, value, placeholder, className, colorMode, onUpdate, targetType?, targetParentId?, excludeNodeId?).
 * @returns Name input JSX.
 */
export const NodeNameInput = ({
  nodeId,
  value,
  placeholder,
  className = 'font-mono flex-1 min-w-0',
  colorMode,
  onUpdate,
  targetType,
  targetParentId,
  excludeNodeId,
}: NodeNameInputProps) => {
  const nodes = useFlowStore((state) => state.nodes);
  const [localVal, setLocalVal] = useState(value || '');
  const [validationState, setValidationState] = useState<'idle' | 'match_error'>('idle');
  const [validationMessage, setValidationMessage] = useState('');

  useEffect(() => {
    setLocalVal(value || '');
    setValidationState('idle');
    setValidationMessage('');
  }, [nodeId, value]);

  const checkCandidate = (raw: string): { clean: string; isDup: boolean; type: string } => {
    const clean = sanitizeSlug(raw);
    if (!clean) return { clean: '', isDup: false, type: '' };

    const { type, parentId, excludeId } = resolveTargetInfo(nodeId, nodes, targetType, targetParentId, excludeNodeId);
    const isDup = isDuplicateResourceName(clean, type, parentId, nodes, excludeId);
    return { clean, isDup, type };
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalVal(raw);

    const { clean, isDup, type } = checkCandidate(raw);
    if (isDup) {
      setValidationState('match_error');
      setValidationMessage(type === 'Namespace' ? 'Namespace already exists' : 'Name already exists');
      return;
    }

    setValidationState('idle');
    setValidationMessage('');

    if (!raw.endsWith('-') && !raw.endsWith(' ') && clean !== value) {
      onUpdate(clean);
    }
  };

  const handleBlur = () => {
    const { clean, isDup } = checkCandidate(localVal);
    if (!clean) {
      setLocalVal(value || '');
      setValidationState('idle');
      setValidationMessage('');
      return;
    }

    if (isDup) {
      // Like web password input: keep user's typed input, stay in error state, do NOT commit to store
      return;
    }

    setValidationState('idle');
    setValidationMessage('');

    if (clean !== value) {
      onUpdate(clean);
      setLocalVal(clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape') {
      setLocalVal(value || '');
      setValidationState('idle');
      setValidationMessage('');
    }
  };

  const isMatchError = validationState === 'match_error';

  return (
    <div className="flex flex-col flex-1 min-w-0">
      <ConfigInput
        value={localVal}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        maxLength={63}
        colorMode={colorMode}
        className={cn(
          className,
          isMatchError && "!border-rose-500 focus:!border-rose-500 text-rose-500 dark:text-rose-400"
        )}
      />
      {isMatchError && (
        <span
          data-testid="duplicate-name-error"
          className="text-[10px] text-rose-500 dark:text-rose-400 font-medium mt-1 leading-tight flex items-center gap-1"
        >
          <AlertCircle size={11} className="shrink-0" />
          <span>{validationMessage}</span>
        </span>
      )}
    </div>
  );
};

interface NodeConfigProps {
  selectedNode: any;
}

const WORKLOAD_NODE_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);
const CONTROLLER_NODE_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
const READY_NODE_TYPES = new Set([
  'Deployment', 'StatefulSet', 'Service', 'Ingress', 'HPA', 'VPA',
  'Internet', 'Namespace', 'PVC', 'ConfigMap', 'Secret', 'Role',
]);

const resolveNodeConfigFlags = (selectedNode: any, data: any, nodes: any[]) => {
  const isWorkload = WORKLOAD_NODE_TYPES.has(selectedNode.type);
  const isConfiguredWorkload = !isWorkload || (data.status === 'ready' && Boolean(data.image));
  const isReady = isConfiguredWorkload && (data.status === 'ready' || READY_NODE_TYPES.has(selectedNode.type));

  const parentNode = selectedNode.parentId
    ? nodes.find((node: any) => node.id === selectedNode.parentId)
    : undefined;
  const parentWorkloadType = parentNode?.type || (selectedNode.parentId ? data.workloadType : undefined);
  const isChildWorkload = CONTROLLER_NODE_TYPES.has(parentWorkloadType || '');
  const isStatefulPod = selectedNode.type === 'StatefulSet'
    || data.workloadType === 'StatefulSet'
    || parentWorkloadType === 'StatefulSet';

  return { isReady, isChildWorkload, isStatefulPod };
};

const randomizePodTitle = (isChildWorkload: boolean): string => {
  return isChildWorkload ? 'Randomize Pod Hash & Replica Suffixes' : 'Randomize Pod Hash';
};

const randomizePodButtonClass = (colorMode: string): string => cn(
  "p-2 rounded border transition-colors flex items-center justify-center shrink-0",
  colorMode === 'dark'
    ? "bg-slate-800 border-slate-700 text-cyan-400 hover:bg-slate-700 hover:text-cyan-300"
    : "bg-slate-100 border-slate-200 text-cyan-600 hover:bg-slate-200 hover:text-cyan-700"
);

const PodBaseNameField = ({
  selectedNode,
  podBaseName,
  colorMode,
  isChildWorkload,
  onUpdate,
}: {
  selectedNode: any;
  podBaseName: string;
  colorMode: string;
  isChildWorkload: boolean;
  onUpdate: (value: string) => void;
}) => (
  <div className="space-y-1.5">
    <ConfigLabel>
      <Type size={10} /> {isChildWorkload ? 'Workload Name (Base)' : 'Name (Base)'}
    </ConfigLabel>
    <NodeNameInput
      nodeId={selectedNode.id}
      value={podBaseName}
      placeholder="pod-name"
      colorMode={colorMode}
      className="font-mono w-full"
      onUpdate={onUpdate}
    />
    {isChildWorkload && (
      <p className="text-[10px] text-slate-500 dark:text-slate-400">
        Renames the parent workload and all of its pods.
      </p>
    )}
  </div>
);

const PodHashField = ({
  podHash,
  colorMode,
  isChildWorkload,
  onRandomize,
}: {
  podHash: string;
  colorMode: string;
  isChildWorkload: boolean;
  onRandomize: () => void;
}) => {
  const title = randomizePodTitle(isChildWorkload);
  return (
    <div className="space-y-1.5">
      <ConfigLabel>
        <Shuffle size={10} /> Pod Template Hash (Read-Only)
      </ConfigLabel>
      <div className="flex items-center gap-1.5">
        <ConfigInput
          value={podHash}
          readOnly
          placeholder="hash"
          colorMode={colorMode}
          className="font-mono flex-1 min-w-0 opacity-80 cursor-not-allowed"
          data-testid="pod-hash-input"
        />
        <button
          type="button"
          title={title}
          aria-label={title}
          data-testid="randomize-pod-hash-btn"
          onClick={onRandomize}
          className={randomizePodButtonClass(colorMode)}
        >
          <Shuffle size={13} />
        </button>
      </div>
      {isChildWorkload && (
        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          Also refreshes replica suffixes for this workload.
        </p>
      )}
    </div>
  );
};

const PodBasicFields = ({
  selectedNode,
  podBaseName,
  podHash,
  colorMode,
  isChildWorkload,
  isStatefulPod,
  onUpdateBaseName,
  onRandomizeHash,
}: {
  selectedNode: any;
  podBaseName: string;
  podHash: string;
  colorMode: string;
  isChildWorkload: boolean;
  isStatefulPod: boolean;
  onUpdateBaseName: (value: string) => void;
  onRandomizeHash: () => void;
}) => (
  <div className="space-y-3">
    <PodBaseNameField
      selectedNode={selectedNode}
      podBaseName={podBaseName}
      colorMode={colorMode}
      isChildWorkload={isChildWorkload}
      onUpdate={onUpdateBaseName}
    />
    {!isStatefulPod && (
      <PodHashField
        podHash={podHash}
        colorMode={colorMode}
        isChildWorkload={isChildWorkload}
        onRandomize={onRandomizeHash}
      />
    )}
  </div>
);

const StandardNameField = ({
  selectedNode,
  value,
  colorMode,
  onUpdate,
}: {
  selectedNode: any;
  value: string;
  colorMode: string;
  onUpdate: (value: string) => void;
}) => (
  <div className="space-y-1.5">
    <ConfigLabel>
      <Type size={10} /> Name
    </ConfigLabel>
    <div className="flex items-center gap-1.5">
      <NodeNameInput
        nodeId={selectedNode.id}
        value={value}
        placeholder="node-name"
        colorMode={colorMode}
        className="font-mono flex-1 min-w-0"
        onUpdate={onUpdate}
      />
    </div>
  </div>
);

/**
 * Main node configuration panel: dispatches per-type settings sections (deployment,
 * service, workload, HPA, resource limit, IAM, etc.) via `useNodeConfigHandler`.
 *
 * @param props - `NodeConfigProps` (selectedNode).
 * @returns Node config JSX or null when nothing to configure.
 */
export const NodeConfig = ({ selectedNode }: NodeConfigProps) => {
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);

  const {
    data,
    podHash,
    podBaseName,
    updatePodBaseName,
    toggleVisibility,
    toggleYaml,
    performUpdate,
    randomizePodHash
  } = useNodeConfigHandler(selectedNode);

  const renderConfig = () => {
    const props = { selectedNode, performUpdate, toggleVisibility, toggleYaml };

    switch (selectedNode.type) {
      case 'Pod':
      case 'Deployment':
      case 'StatefulSet':
        return <WorkloadConfig {...props} />;
      case 'Service':
        return <ServiceConfig {...props} />;
      case 'Ingress':
        return <IngressConfig {...props} />;
      case 'HPA':
        return <HPAConfig {...props} />;
      case 'VPA':
        return <VPAConfig selectedNode={selectedNode} performUpdate={performUpdate} />;
      case 'Internet':
        return <InternetConfig {...props} />;
      case 'PVC':
        return <PVCConfig {...props} />;
      case 'ConfigMap':
      case 'Secret':
        return <DataResourceConfig {...props} />;
      case 'Role':
        return <RoleConfig data={data} nodeId={selectedNode.id} />;
      default:
        return null;
    }
  };

  const { isReady, isChildWorkload, isStatefulPod } = resolveNodeConfigFlags(selectedNode, data, nodes);

  return (
    <div className="space-y-4">
      {/* Basic Node Configuration */}
      {selectedNode.type === 'Pod' ? (
        <PodBasicFields
          selectedNode={selectedNode}
          podBaseName={podBaseName}
          podHash={podHash}
          colorMode={colorMode}
          isChildWorkload={isChildWorkload}
          isStatefulPod={isStatefulPod}
          onUpdateBaseName={updatePodBaseName}
          onRandomizeHash={randomizePodHash}
        />
      ) : (
        <StandardNameField
          selectedNode={selectedNode}
          value={data.label || ''}
          colorMode={colorMode}
          onUpdate={(newLabel) => updateNodeData(selectedNode.id, { label: newLabel })}
        />
      )}

      {renderConfig()}

      {((data.roles && data.roles.length > 0) || (data.configMaps && data.configMaps.length > 0) || (data.secrets && data.secrets.length > 0) || (data.hpas && data.hpas.length > 0) || (data.vpas && data.vpas.length > 0) || (data.resourceLimits && data.resourceLimits.length > 0)) && (
        <div className="pt-2 border-t border-slate-700/30 flex flex-wrap items-center gap-2">
          {selectedNode.type !== 'Role' && (
            <RoleSettingsSection data={data} nodeId={selectedNode.id} />
          )}

          {selectedNode.type !== 'ConfigMap' && selectedNode.type !== 'Role' && (
            <ConfigMapSettingsSection data={data} nodeId={selectedNode.id} />
          )}

          {selectedNode.type !== 'Secret' && selectedNode.type !== 'Role' && (
            <SecretSettingsSection data={data} nodeId={selectedNode.id} />
          )}

          <ResourceLimitSettingsSection data={data} nodeId={selectedNode.id} />

          <HPASettingsSection data={data} nodeId={selectedNode.id} />
          <VPASettingsSection data={data} nodeId={selectedNode.id} />
        </div>
      )}

      {['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(selectedNode.type) && (
        <button
          type="button"
          onClick={() => {
            const setTerminalOpen = useFlowStore.getState().setTerminalOpen;
            const setTerminalActiveTab = useFlowStore.getState().setTerminalActiveTab;
            const setTerminalSelectedResourceId = useFlowStore.getState().setTerminalSelectedResourceId;

            setTerminalSelectedResourceId(selectedNode.id);
            setTerminalActiveTab('logs');
            setTerminalOpen(true);
          }}
          className={cn(
            "w-full flex items-center justify-center gap-2 py-2 px-4 rounded text-xs font-bold transition-all border shadow-sm mt-4",
            colorMode === 'dark'
              ? "bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700 hover:text-emerald-300"
              : "bg-slate-100 border-slate-200 text-emerald-600 hover:bg-slate-200 hover:text-emerald-700"
          )}
        >
          <Terminal size={13} />
          View Logs (kubectl logs)
        </button>
      )}

      <div className={cn(
        "mt-6 pt-4 border-t text-center",
        isReady ? "text-emerald-500" : "text-red-500"
      )}>
        <span className="text-[8px] font-bold uppercase tracking-[0.2em]">
          Status: {isReady ? 'Ready to Deploy' : 'Configuration Required'}
        </span>
      </div>
    </div>
  );
};
