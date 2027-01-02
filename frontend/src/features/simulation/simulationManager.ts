import { Node, Edge } from '@xyflow/react';
import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { getWorkloadHpaConfigs, hasUsableHpaResources } from '@/domain/k8s/resourceLimitHelpers';
import { getEdgeGraphIndex, getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

export {
  resetSimulationNodes,
  pauseSimulation,
  stopSimulation,
  canStartSimulation,
} from './simulationManagerLifecycle';
export {
  countReadyReplicas,
  broadcastMetrics,
  hasMonitorError,
  getMetricsChannel,
  setMetricsChannel,
} from './simulationManagerMetrics';

/**
 * Validates HPA targets for the resource requests their metrics need.
 *
 * @param nodes List of all flow nodes.
 * @param edges List of all flow edges.
 * @param savedResourceLimits Reusable Resource Limit library for effective resolution.
 * @returns boolean True if all HPA targets are valid.
 */
export const validateHpaTargets = (
  nodes: Node[],
  edges: Edge[],
  savedResourceLimits: K8sResourceLimitItem[] = []
): boolean => {
    const workloads = nodes.filter(n =>
      n.type === 'Deployment' ||
      n.type === 'StatefulSet' ||
      n.type === 'ReplicaSet'
    );
    const nodeIndex = getNodeGraphIndex(nodes);
    const edgeIndex = getEdgeGraphIndex(edges);

    for (const target of workloads) {
      const data = target.data as K8sNodeData;
      const hasAttachedHpa = Array.isArray(data.hpas) && data.hpas.length > 0;
      const hasConnectedHpa = edgeIndex
        .getByTarget(target.id)
        .some(edge => nodeIndex.getById(edge.source)?.type === 'HPA');

      if (!hasAttachedHpa && !hasConnectedHpa) continue;

      const configs = getWorkloadHpaConfigs(target.id, data, nodes, edges);
      if (!hasUsableHpaResources(data, savedResourceLimits, configs)) return false;
    }
    return true;
};
