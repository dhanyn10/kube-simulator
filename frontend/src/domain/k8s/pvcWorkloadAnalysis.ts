import { Node, Edge } from '@xyflow/react';
import { getAssignedWorker, getWorkerForIndex, isWorkerId } from './workerNodeHelpers';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  collectWorkloadChildPods,
  getConnectedWorkloadIds,
  isStatefulSetNode,
  type PvcNamespaceConflict,
  type PvcTemplateConflict,
  type PvcWorkloadAnalysis,
} from './pvcAnalysisTypes';

/**
 * Analyzes a controller workload node (Deployment, StatefulSet, ReplicaSet) for PVC connection.
 */
const resolveControllerWorkers = (
  node: Node,
  childPods: Node[],
  effectiveReplicas: number
): string[] => {
  const workers: string[] = [];
  const assigned = node.data?.assignedNode;

  if (childPods.length > 0) {
    childPods.forEach((childPod) => workers.push(getAssignedWorker(childPod.data, childPod.id)));
  }

  if (childPods.length < effectiveReplicas) {
    const missingCount = effectiveReplicas - childPods.length;
    for (let missingPodIndex = 0; missingPodIndex < missingCount; missingPodIndex++) {
      if (typeof assigned === 'string' && isWorkerId(assigned)) {
        workers.push(assigned);
      } else {
        workers.push(getWorkerForIndex(childPods.length + missingPodIndex));
      }
    }
  }

  return workers;
};

const analyzeControllerWorkload = (
  node: Node,
  allNodes: Node[]
): { replicas: number; pods: Node[]; workers: string[] } => {
  const isStatefulSet = isStatefulSetNode(node);
  const childPods = collectWorkloadChildPods(node, allNodes);

  if (isStatefulSet) {
    const firstPod = childPods[0];
    const worker = firstPod
      ? getAssignedWorker(firstPod.data, firstPod.id)
      : getAssignedWorker(node.data, node.id);
    return {
      replicas: 1,
      pods: firstPod ? [firstPod] : [],
      workers: [worker],
    };
  }

  const rep = Number(node.data?.replicas);
  const safeRep = Number.isNaN(rep) || rep < 1 ? 1 : rep;
  const effectiveReplicas = Math.max(childPods.length, safeRep);

  const workers = resolveControllerWorkers(node, childPods, effectiveReplicas);

  return {
    replicas: effectiveReplicas,
    pods: childPods,
    workers,
  };
};

interface WorkloadAccumulation {
  connectedPods: Node[];
  podIdsSeen: Set<string>;
  distinctWorkerNodes: Set<string>;
}

const checkWorkloadNamespaceConflict = (
  pvcNamespace: string,
  workloadNode: Node,
  nodes: Node[],
  currentConflict?: PvcNamespaceConflict
): PvcNamespaceConflict | undefined => {
  if (currentConflict) return currentConflict;
  const workloadNamespace = resolveNodeNamespace(workloadNode, nodes);
  if (pvcNamespace !== workloadNamespace) {
    return {
      pvcNs: pvcNamespace,
      workloadNs: workloadNamespace,
      workloadLabel: String(workloadNode.data?.label || workloadNode.id),
    };
  }
  return undefined;
};

const isControllerWorkload = (node: Node): boolean => {
  return (
    node.type === 'Deployment' ||
    node.type === 'StatefulSet' ||
    node.type === 'ReplicaSet' ||
    node.data?.workloadType === 'StatefulSet'
  );
};

const addPodsAndWorkers = (
  target: WorkloadAccumulation,
  pods: Node[],
  workers: string[]
) => {
  for (const pod of pods) {
    if (!target.podIdsSeen.has(pod.id)) {
      target.podIdsSeen.add(pod.id);
      target.connectedPods.push(pod);
    }
  }
  for (const workerNode of workers) {
    target.distinctWorkerNodes.add(workerNode);
  }
};

const processStandalonePod = (
  node: Node,
  connectedIds: Set<string>,
  target: WorkloadAccumulation
): number => {
  const parentId = String(node.parentId || node.data?.parentId || '');
  if (parentId && connectedIds.has(parentId)) {
    return 0;
  }
  const workerNode = getAssignedWorker(node.data, node.id);
  addPodsAndWorkers(target, [node], [workerNode]);
  return 1;
};

const processConnectedWorkloadNode = (
  node: Node,
  connectedIds: Set<string>,
  nodes: Node[],
  target: WorkloadAccumulation
): number => {
  if (isControllerWorkload(node)) {
    const controllerAnalysis = analyzeControllerWorkload(node, nodes);
    addPodsAndWorkers(target, controllerAnalysis.pods, controllerAnalysis.workers);
    return controllerAnalysis.replicas;
  }
  if (node.type === 'Pod') {
    return processStandalonePod(node, connectedIds, target);
  }
  return 0;
};

const detectPvcTemplateConflict = (
  connectedNodes: Node[]
): PvcTemplateConflict | undefined => {
  const workloads = connectedNodes.filter(
    (node) => isControllerWorkload(node) || node.type === 'Pod'
  );
  const statefulSets = workloads.filter(isStatefulSetNode);
  if (statefulSets.length === 0) return undefined;

  const firstSS = statefulSets[0];
  const firstSsLabel = String(firstSS.data?.label || firstSS.id);

  if (statefulSets.length > 1) {
    const secondSS = statefulSets[1];
    return {
      statefulSetLabel: firstSsLabel,
      otherWorkloadLabel: String(secondSS.data?.label || secondSS.id),
    };
  }

  const nonStatefulSets = workloads.filter(
    (node) =>
      !isStatefulSetNode(node) &&
      !(node.type === 'Pod' && (node.parentId === firstSS.id || node.data?.parentId === firstSS.id))
  );
  if (nonStatefulSets.length > 0) {
    const nonSS = nonStatefulSets[0];
    return {
      statefulSetLabel: firstSsLabel,
      otherWorkloadLabel: String(nonSS.data?.label || nonSS.id),
    };
  }

  return undefined;
};

/**
 * Analyzes all workloads, child pods, worker nodes, and namespaces connected to a PVC node.
 */
export const analyzePvcWorkloadConnections = (
  pvcNode: Node,
  nodes: Node[],
  edges: Edge[]
): PvcWorkloadAnalysis => {
  const connectedEdges = edges.filter((edge) => edge.source === pvcNode.id || edge.target === pvcNode.id);
  const connectedIds = getConnectedWorkloadIds(pvcNode.id, edges);
  const pvcNamespace = resolveNodeNamespace(pvcNode, nodes);

  let namespaceConflict: PvcWorkloadAnalysis['namespaceConflict'];
  const target: WorkloadAccumulation = {
    connectedPods: [],
    podIdsSeen: new Set<string>(),
    distinctWorkerNodes: new Set<string>(),
  };
  let totalReplicas = 0;
  const connectedWorkloadNodes: Node[] = [];

  for (const connectedId of connectedIds) {
    const targetNode = nodes.find((candidateNode) => candidateNode.id === connectedId);
    if (!targetNode) continue;

    connectedWorkloadNodes.push(targetNode);
    namespaceConflict = checkWorkloadNamespaceConflict(pvcNamespace, targetNode, nodes, namespaceConflict);
    totalReplicas += processConnectedWorkloadNode(targetNode, connectedIds, nodes, target);
  }

  const templateConflict = detectPvcTemplateConflict(connectedWorkloadNodes);

  const workerNodeConflict =
    target.distinctWorkerNodes.size > 1
      ? { workerNodes: Array.from(target.distinctWorkerNodes).sort((left, right) => left.localeCompare(right)) }
      : undefined;

  return {
    totalReplicas,
    connectedEdges,
    connectedPods: target.connectedPods,
    distinctWorkerNodes: target.distinctWorkerNodes,
    namespaceConflict,
    workerNodeConflict,
    templateConflict,
  };
};
