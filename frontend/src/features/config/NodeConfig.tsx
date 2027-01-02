import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { Terminal } from 'lucide-react';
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
import {
  PodBasicFields,
  StandardNameField,
  resolveNodeConfigFlags,
} from './NodeConfigFields';

export { resolveTargetInfo } from '@/features/nodes/nodeUtils';
export { NodeNameInput } from './NodeNameInput';

interface NodeConfigProps {
  selectedNode: any;
}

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
        return <RoleConfig data={data} nodeId={selectedNode.id} performUpdate={performUpdate} />;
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
          className={classNames(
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

      <div className={classNames(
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
