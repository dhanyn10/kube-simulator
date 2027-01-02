import { classNames } from '@/lib/utils';
import { Type, Shuffle } from 'lucide-react';
import { ConfigInput, ConfigLabel } from '@/features/ui/ConfigFieldControls';
import { NodeNameInput } from './NodeNameInput';
import { resolveEffectiveWorkloadKind } from '@/lib/serviceTargetPortResolver';

const WORKLOAD_NODE_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);
const CONTROLLER_NODE_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
const READY_NODE_TYPES = new Set([
  'Deployment', 'StatefulSet', 'Service', 'Ingress', 'HPA', 'VPA',
  'Internet', 'Namespace', 'PVC', 'ConfigMap', 'Secret', 'Role',
]);

export const resolveNodeConfigFlags = (selectedNode: any, data: any, nodes: any[]) => {
  const isWorkload = WORKLOAD_NODE_TYPES.has(selectedNode.type);
  const isConfiguredWorkload = !isWorkload || (data.status === 'ready' && Boolean(data.image));
  const isReady = isConfiguredWorkload && (data.status === 'ready' || READY_NODE_TYPES.has(selectedNode.type));

  const parentNode = selectedNode.parentId
    ? nodes.find((node: any) => node.id === selectedNode.parentId)
    : undefined;
  let parentWorkloadKind = parentNode
    ? resolveEffectiveWorkloadKind(parentNode)
    : undefined;
  if (!parentNode && selectedNode.parentId) {
    parentWorkloadKind = data.workloadType;
  }
  const isChildWorkload = CONTROLLER_NODE_TYPES.has(parentWorkloadKind || '');
  const isStatefulPod = resolveEffectiveWorkloadKind(selectedNode) === 'StatefulSet'
    || parentWorkloadKind === 'StatefulSet';

  return { isReady, isChildWorkload, isStatefulPod };
};

const randomizePodTitle = (isChildWorkload: boolean): string => {
  return isChildWorkload ? 'Randomize Pod Hash & Replica Suffixes' : 'Randomize Pod Hash';
};

const randomizePodButtonClass = (colorMode: string): string => classNames(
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

export const PodBasicFields = ({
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

export const StandardNameField = ({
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
