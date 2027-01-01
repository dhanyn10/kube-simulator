import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Network } from 'lucide-react';
import { BaseNode } from './BaseNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { classNames } from '@/lib/utils';
import { getNodeGraphIndex, type NodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';
import { NodeMetricRow } from './NodeMetricRow';

const isMatchingServiceSelectorNode = (n: any, serviceType: string, selector: string): boolean => {
  if (serviceType === 'LoadBalancer' && n.type === 'Ingress') {
    const label = (n.data?.label as string) || n.id;
    return label === selector;
  }
  if (n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet') {
    const label = (n.data?.label as string) || (n.data?.baseName as string) || n.id;
    return label === selector;
  }
  if (n.type === 'Pod' && !n.parentId && !n.data?.parentId) {
    const label = (n.data?.label as string) || (n.data?.baseName as string) || n.id;
    return label === selector;
  }
  return false;
};

const resolveValidServiceSelectorDisplay = (
  data: K8sNodeData,
  serviceType: string,
  nodeIndex: NodeGraphIndex
): { isSelectorValid: boolean; selectorText: string; isIngressTarget: boolean } => {
  const ingressNodes = nodeIndex.getByType('Ingress');
  if (serviceType === 'LoadBalancer' && Array.isArray(data.ingressTargets) && data.ingressTargets.length > 0) {
    const validTargets = data.ingressTargets.filter((targetLabel) =>
      ingressNodes.some((n) => ((n.data?.label as string) || n.id) === targetLabel)
    );
    if (validTargets.length > 0) {
      return { isSelectorValid: true, selectorText: validTargets.join(', '), isIngressTarget: true };
    }
  }

  const isIngress = Boolean(
    serviceType === 'LoadBalancer' &&
    data.selector &&
    ingressNodes.some((n) => (((n.data?.label as string) || n.id) === data.selector))
  );

  const selector = data.selector ? String(data.selector) : '';
  const isSingleValid = Boolean(
    selector &&
    nodeIndex.getNodesByLabel(selector).some((n) => isMatchingServiceSelectorNode(n, serviceType, selector))
  );

  return {
    isSelectorValid: isSingleValid,
    selectorText: isSingleValid ? selector : '---',
    isIngressTarget: isIngress,
  };
};

/**
 * Service node card: shows service type, node port (when NodePort/LoadBalancer),
 * and selector display (inline or validated).
 */
export const ServiceNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);

  const serviceType = data.serviceType || 'ClusterIP';
  const showNodePort = (serviceType === 'NodePort' || serviceType === 'LoadBalancer') && Boolean(data.nodePort);

  const { isSelectorValid, selectorText, isIngressTarget } = useFlowStore(
    useShallow((state) => resolveValidServiceSelectorDisplay(data, serviceType, getNodeGraphIndex(state.nodes)))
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
            {serviceType}
          </NodeMetricRow>
        )}
        {data.displaySettings?.port !== false && (
          <NodeMetricRow
            label="port:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {data.port || 80}
          </NodeMetricRow>
        )}
        {data.displaySettings?.targetPort !== false && (
          <NodeMetricRow
            label="targetPort:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {data.targetPort || 80}
          </NodeMetricRow>
        )}
        {showNodePort && data.displaySettings?.nodePort !== false && (
          <NodeMetricRow
            label="nodePort:"
            labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
            valueClassName="font-bold text-mat-amber"
          >
            {data.nodePort}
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
