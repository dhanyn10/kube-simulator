import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Network } from 'lucide-react';
import { BaseNode } from './BaseNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { classNames } from '@/lib/utils';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';
import { resolveValidServiceSelectorDisplay } from '@/domain/k8s/serviceSelectorDisplay';
import {
  determineServiceNodePort,
  resolveServiceCardPorts,
  resolveServiceCardType,
} from '@/lib/serviceTargetPortResolver';
import { NodeMetricRow } from './NodeMetricRow';

/**
 * Service node card: shows service type, node port (when NodePort/LoadBalancer),
 * and selector display (inline or validated).
 */
export const ServiceNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);

  const serviceType = data.serviceType || 'ClusterIP';
  const displayNodePort = determineServiceNodePort(data);
  const showNodePort = displayNodePort !== undefined;

  const {
    isSelectorValid,
    selectorText,
    isIngressTarget,
    port: displayPort,
    targetPort: displayTargetPort,
    serviceType: displayServiceType,
  } = useFlowStore(
    useShallow((state) => ({
      ...resolveValidServiceSelectorDisplay(data, serviceType, getNodeGraphIndex(state.nodes)),
      ...resolveServiceCardPorts(props.id, data, state.nodes, state.edges),
      serviceType: resolveServiceCardType(props.id, data, state.nodes, state.edges),
    }))
  );

  return (
    <BaseNode {...props} data={data} title="Service" icon={Network} color="amber" id={props.id} type={props.type}>
      <div className="space-y-1.5 mt-1">
        {data.displaySettings?.serviceType !== false && (
          <NodeMetricRow
            label="type:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {displayServiceType}
          </NodeMetricRow>
        )}
        {data.displaySettings?.port !== false && (
          <NodeMetricRow
            label="port:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {displayPort}
          </NodeMetricRow>
        )}
        {data.displaySettings?.targetPort !== false && (
          <NodeMetricRow
            label="targetPort:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {displayTargetPort}
          </NodeMetricRow>
        )}
        {showNodePort && data.displaySettings?.nodePort !== false && (
          <NodeMetricRow
            label="nodePort:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {displayNodePort}
          </NodeMetricRow>
        )}
      </div>

      {data.displaySettings?.selector !== false && (
        <div className="mt-auto pt-2 border-t border-slate-700/30">
          <span className="text-[8px] uppercase font-bold text-slate-500">
            {isIngressTarget ? "Routing Target" : "Selector"}
          </span>
          <div
            className={classNames(
              "text-[9px] font-mono mt-0.5 break-all font-bold",
              isSelectorValid ? "" : "text-rose-400"
            )}
            style={isSelectorValid ? { color: 'var(--color-mat-amber)' } : undefined}
          >
            {isIngressTarget ? `ingress: ${selectorText}` : `app: ${selectorText}`}
          </div>
        </div>
      )}
    </BaseNode>
  );
});
