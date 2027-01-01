import type { K8sNodeData } from '@/types';
import type { GraphNodeLike, NodeGraphIndex } from './nodeGraphIndex';

export interface ServiceSelectorDisplay {
  isSelectorValid: boolean;
  selectorText: string;
  isIngressTarget: boolean;
}

type ServiceSelectorData = Pick<K8sNodeData, 'selector' | 'ingressTargets'>;

const getIngressLabel = (node: GraphNodeLike): string =>
  (node.data?.label as string) || node.id;

const getWorkloadLabel = (node: GraphNodeLike): string =>
  (node.data?.label as string) || (node.data?.baseName as string) || node.id;

/**
 * Checks whether a canvas node can satisfy a Service selector.
 *
 * Workload controllers match on label/baseName/id; LoadBalancer services may
 * also target Ingresses. Child pods cannot be targeted directly.
 */
export const isMatchingServiceSelectorNode = (
  node: GraphNodeLike,
  serviceType: string,
  selector: string
): boolean => {
  if (serviceType === 'LoadBalancer' && node.type === 'Ingress') {
    return getIngressLabel(node) === selector;
  }
  if (node.type === 'Deployment' || node.type === 'StatefulSet' || node.type === 'ReplicaSet') {
    return getWorkloadLabel(node) === selector;
  }
  if (node.type === 'Pod' && !node.parentId && !node.data?.parentId) {
    return getWorkloadLabel(node) === selector;
  }
  return false;
};

/**
 * Resolves the selector text displayed on a Service card using the cached
 * canvas graph index. Valid LoadBalancer `ingressTargets` take precedence over
 * a single selector.
 */
export const resolveValidServiceSelectorDisplay = (
  data: ServiceSelectorData,
  serviceType: string,
  nodeIndex: NodeGraphIndex
): ServiceSelectorDisplay => {
  const ingressNodes = nodeIndex.getByType('Ingress');

  if (serviceType === 'LoadBalancer' && Array.isArray(data.ingressTargets) && data.ingressTargets.length > 0) {
    const validTargets = data.ingressTargets.filter((targetLabel) =>
      ingressNodes.some((node) => getIngressLabel(node) === targetLabel)
    );
    if (validTargets.length > 0) {
      return { isSelectorValid: true, selectorText: validTargets.join(', '), isIngressTarget: true };
    }
  }

  const selector = data.selector ? String(data.selector) : '';
  const isIngress = Boolean(
    serviceType === 'LoadBalancer' &&
    selector &&
    ingressNodes.some((node) => getIngressLabel(node) === selector)
  );
  const isSingleValid = Boolean(
    selector &&
    nodeIndex.getNodesByLabel(selector).some((node) =>
      isMatchingServiceSelectorNode(node, serviceType, selector)
    )
  );

  return {
    isSelectorValid: isSingleValid,
    selectorText: isSingleValid ? selector : '---',
    isIngressTarget: isIngress,
  };
};
