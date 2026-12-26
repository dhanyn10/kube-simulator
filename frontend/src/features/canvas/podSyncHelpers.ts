import { Node } from '@xyflow/react';
import { getWorkerForIndex } from '@/domain/k8s/workerNodeHelpers';
import { K8sNodeData } from '@/types';
import { EMPTY_ATTACHED_RESOURCE_PATCH } from '@/domain/k8s/attachedResources';
import { getReplicaThresholds } from '@/features/canvas/layoutHelpers';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import { generateRandomHash, formatPodName } from '@/lib/utils';

const selectValue = <T>(templateVal: T | undefined, deployVal: T | undefined, fallbackVal?: T): T | undefined => {
  if (templateVal !== undefined && templateVal !== null) {
    return templateVal;
  }
  if (deployVal !== undefined && deployVal !== null) {
    return deployVal;
  }
  return fallbackVal;
};

// Helper to extract common pod data from deployment or template
const getCommonPodData = (deployment: Node, currentPods: Node[], dataTemplate?: Node) => {
  const templatePod = dataTemplate || currentPods[0];
  const deploymentData = deployment.data as unknown as K8sNodeData;
  const templatePodData = templatePod?.data as unknown as K8sNodeData | undefined;

  const displaySettings = dataTemplate ? dataTemplate.data.displaySettings : (deploymentData?.displaySettings ?? templatePodData?.displaySettings);

  return {
    image: selectValue(templatePodData?.image, deploymentData.image),
    webserver: selectValue(templatePodData?.webserver, deploymentData.webserver, 'none'),
    runtime: selectValue(templatePodData?.runtime, deploymentData.runtime, 'none'),
    framework: selectValue(templatePodData?.framework, deploymentData.framework),
    status: selectValue(templatePodData?.status, deploymentData.status, 'pending'),
    label: selectValue(templatePodData?.label, deploymentData.label, 'new-app-pod'),
    isAutoNamed: selectValue(templatePodData?.isAutoNamed, deploymentData.isAutoNamed, true),
    cpuLimit: selectValue(templatePodData?.cpuLimit, deploymentData.cpuLimit),
    memoryLimit: selectValue(templatePodData?.memoryLimit, deploymentData.memoryLimit),
    cpuRequest: selectValue(templatePodData?.cpuRequest, deploymentData.cpuRequest),
    memoryRequest: selectValue(templatePodData?.memoryRequest, deploymentData.memoryRequest),
    displaySettings,
    ...EMPTY_ATTACHED_RESOURCE_PATCH,
  };
};

interface PodNodeParams {
  replicas: number;
  totalReplicas: number;
  deploymentId: string;
  podName: string;
  baseName: string;
  podHash: string;
  replicaSuffix: string;
  replicaSuffixes?: string[];
}

// Helper to update an existing pod node
const updatePodNode = (
  existingPod: Node,
  commonData: any,
  params: PodNodeParams,
  parentData?: Partial<K8sNodeData>
): Node => {
  const { replicas, totalReplicas, deploymentId, podName, baseName, podHash, replicaSuffix, replicaSuffixes } = params;
  const minSize = getPodMinimumSize({ ...existingPod.data, ...commonData, replicas }, parentData);
  const width = existingPod.data?.isManuallyResized
    ? Math.max(existingPod.width || 0, existingPod.measured?.width || 0, minSize.width)
    : minSize.width;
  const minHeight = existingPod.data?.isManuallyResized
    ? Math.max(existingPod.height || 0, existingPod.measured?.height || 0, minSize.height)
    : minSize.height;

  return {
    ...existingPod,
    parentId: deploymentId,
    width,
    height: existingPod.height || minHeight,
    style: { width, minHeight },
    measured: existingPod.measured || { width, height: minHeight },
    extent: 'parent',
    data: {
      ...existingPod.data,
      ...commonData,
      parentId: deploymentId,
      baseName,
      podHash,
      replicaSuffix,
      replicaSuffixes,
      label: podName,
      replicas,
      parentReplicas: totalReplicas
    }
  };
};

// Helper to create a new pod node
const createPodNode = (
  commonData: any,
  params: PodNodeParams,
  parentData?: Partial<K8sNodeData>
): Node => {
  const { replicas, totalReplicas, deploymentId, podName, baseName, podHash, replicaSuffix, replicaSuffixes } = params;
  const id = `pod-${crypto.randomUUID().split('-')[0]}`;
  const minSize = getPodMinimumSize({ ...commonData, replicas }, parentData);
  return {
    id,
    type: 'Pod',
    position: { x: 0, y: 0 },
    parentId: deploymentId,
    width: minSize.width,
    height: minSize.height,
    style: { width: minSize.width, minHeight: minSize.height },
    measured: { width: minSize.width, height: minSize.height },
    extent: 'parent',
    data: {
      type: 'Pod',
      parentId: deploymentId,
      replicas,
      parentReplicas: totalReplicas,
      ...commonData,
      baseName,
      podHash,
      replicaSuffix,
      replicaSuffixes,
      label: podName,
      onDelete: () => {},
      onRename: () => {},
    }
  };
};

const resolveGroupPodHash = (
  isStatefulSet: boolean,
  data: Partial<K8sNodeData>,
  currentPods: Node[],
  forceRandomize: boolean
): string => {
  if (isStatefulSet) return '';
  if (forceRandomize) return generateRandomHash(5);
  const existingHash = (data.podHash as string) || (currentPods[0]?.data?.podHash as string);
  return existingHash || generateRandomHash(5);
};

interface ReplicaSuffixInfo {
  replicaSuffix: string;
  replicaSuffixes?: string[];
  nextOrdinal: number;
}

const resolveReplicaGroupSuffixes = (
  replicas: number,
  existingPod: Node | undefined,
  forceRandomize: boolean
): { replicaSuffix: string; replicaSuffixes: string[] } => {
  const existingList = (existingPod?.data?.replicaSuffixes as string[]) || [];
  const replicaSuffixes: string[] = [];
  for (let r = 0; r < replicas; r++) {
    if (!forceRandomize && existingList[r]) {
      replicaSuffixes.push(existingList[r]);
    } else {
      replicaSuffixes.push(generateRandomHash(5));
    }
  }
  return { replicaSuffix: replicaSuffixes[0], replicaSuffixes };
};

const resolvePodSuffixInfo = (
  isStatefulSet: boolean,
  replicas: number,
  existingPod: Node | undefined,
  currentOrdinal: number,
  forceRandomize: boolean
): ReplicaSuffixInfo => {
  if (isStatefulSet) {
    return {
      replicaSuffix: String(currentOrdinal),
      nextOrdinal: currentOrdinal + replicas,
    };
  }

  if (replicas === 1) {
    const existingSuffix = existingPod?.data?.replicaSuffix as string;
    const replicaSuffix = !forceRandomize && existingSuffix ? existingSuffix : generateRandomHash(5);
    return { replicaSuffix, nextOrdinal: currentOrdinal };
  }

  const { replicaSuffix, replicaSuffixes } = resolveReplicaGroupSuffixes(replicas, existingPod, forceRandomize);
  return {
    replicaSuffix,
    replicaSuffixes,
    nextOrdinal: currentOrdinal,
  };
};

/**
 * Synchronizes child pod nodes within a Deployment controller based on replica count thresholds
 * and agile randomization rules. Generates group pod hashes and per-replica unique suffixes.
 *
 * @param deployment - Parent Deployment canvas node.
 * @param currentPods - Array of existing child Pod canvas nodes belonging to this deployment.
 * @param dataTemplate - Optional template Pod node to copy configuration settings from.
 * @param forceRandomize - Flag indicating whether group and replica hash suffixes should be re-randomized.
 * @returns Array of synchronized child Pod canvas nodes.
 */
export const syncPodsInDeployment = (
  deployment: Node,
  currentPods: Node[],
  dataTemplate?: Node,
  forceRandomize = false
): Node[] => {
  const data = deployment.data as unknown as K8sNodeData;
  const totalReplicas = data.replicas || 0;
  const targetPodReplicas = getReplicaThresholds(totalReplicas);
  const commonData = getCommonPodData(deployment, currentPods, dataTemplate);

  const baseName = (data.label as string) || commonData.label || 'pod';
  const isStatefulSet = deployment.type === 'StatefulSet' || data.workloadType === 'StatefulSet';

  // Step 1: Generate or preserve a single 5-character group podHash for Deployment or empty for StatefulSet
  const groupPodHash = resolveGroupPodHash(isStatefulSet, data, currentPods, forceRandomize);
  data.podHash = groupPodHash;

  // Step 2: Iterate over target pod replica groups and assign unique per-pod replica suffixes or ordinal indices
  let currentOrdinal = 0;
  return targetPodReplicas.map((replicas, index) => {
    const existingPod = currentPods[index];
    const { replicaSuffix, replicaSuffixes, nextOrdinal } = resolvePodSuffixInfo(
      isStatefulSet,
      replicas,
      existingPod,
      currentOrdinal,
      forceRandomize
    );
    currentOrdinal = nextOrdinal;

    const podName = isStatefulSet
      ? `${baseName}-${replicaSuffix}`
      : formatPodName(baseName, groupPodHash, replicaSuffix, totalReplicas);

    const params: PodNodeParams = {
      replicas,
      totalReplicas,
      deploymentId: deployment.id,
      podName,
      baseName,
      podHash: groupPodHash,
      replicaSuffix,
      replicaSuffixes,
    };

    const podDataWithWorkloadType = {
      ...commonData,
      restartPolicy: 'Always',
      workloadType: isStatefulSet ? 'StatefulSet' : 'Deployment'
    };

    const parentData = deployment.data as unknown as K8sNodeData;
    const syncedPod = existingPod
      ? updatePodNode(existingPod, podDataWithWorkloadType, params, parentData)
      : createPodNode(podDataWithWorkloadType, params, parentData);
    // Spread replicas across simulated worker nodes (round-robin) unless explicitly pinned
    if (!syncedPod.data.assignedNode) {
      syncedPod.data = { ...syncedPod.data, assignedNode: getWorkerForIndex(index) };
    }
    return syncedPod;
  });
};
