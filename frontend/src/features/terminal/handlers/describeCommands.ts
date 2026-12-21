import { Node } from '@xyflow/react';
import { safeRandom } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { findNodeByTargetName } from '../log/nodeLookup';
import { printNodeEnvironment } from '../log/envPrinters';
import {
  HPA_DEFAULT_MAX_REPLICAS,
  HPA_DEFAULT_MIN_REPLICAS,
  HPA_DEFAULT_TARGET_CPU,
} from '@/features/workload/hpaConfig';

/**
 * Prints detailed resource specifications and scheduled events for a matched canvas node.
 *
 * @param foundNode - Matched node instance.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @param addActivityLog - Function callback to append log lines.
 */
const printNodeDescription = (
  foundNode: Node,
  isSimulating: boolean,
  addActivityLog: (line: string) => void
) => {
  const name = (foundNode.data?.label as string) || foundNode.id;
  const status = (foundNode.data?.status as string) || (isSimulating ? 'Running' : 'Pending');
  const image = (foundNode.data?.image as string) || 'nginx:latest';
  const cpu = (foundNode.data?.cpuLimit as string) || '500m';
  const memory = (foundNode.data?.memoryLimit as string) || '256Mi';

  addActivityLog(`Name:         ${name}`);
  addActivityLog(`Namespace:    default`);
  addActivityLog(`Status:       ${status}`);
  addActivityLog(`IP:           10.244.0.${Math.floor(safeRandom() * 253) + 2}`);
  addActivityLog(`Containers:`);
  addActivityLog(`  app-container:`);
  addActivityLog(`    Image:      ${image}`);
  addActivityLog(`    Limits:`);
  addActivityLog(`      cpu:      ${cpu}`);
  addActivityLog(`      memory:   ${memory}`);
  printNodeEnvironment(foundNode.data, addActivityLog);
  addActivityLog(`Events:`);
  addActivityLog(`  Type    Reason     Age   From               Message`);
  addActivityLog(`  ----    ------     ----  ----               -------`);
  addActivityLog(`  Normal  Scheduled  1m    default-scheduler  Successfully assigned default/${name} to minikube-worker-1`);
  addActivityLog(`  Normal  Pulling    50s   kubelet            Pulling image "${image}"`);
  addActivityLog(`  Normal  Pulled     45s   kubelet            Successfully pulled image "${image}"`);
  addActivityLog(`  Normal  Created    44s   kubelet            Created container app-container`);
  addActivityLog(`  Normal  Started    44s   kubelet            Started container app-container`);
};

const printNamespaceDescription = (namespaceNode: Node, addActivityLog: (line: string) => void) => {
  const name = (namespaceNode.data?.label as string) || namespaceNode.id;
  addActivityLog(`Name:               ${name}`);
  addActivityLog(`Status:             ${String(namespaceNode.data?.status || 'Active')}`);
};

const printServiceDescription = (serviceNode: Node, addActivityLog: (line: string) => void) => {
  const name = (serviceNode.data?.label as string) || serviceNode.id;
  addActivityLog(`Name:               ${name}`);
  addActivityLog(`Type:               ${String(serviceNode.data?.serviceType || 'ClusterIP')}`);
  addActivityLog(`Port:               ${String(serviceNode.data?.port || 80)}/TCP`);
  addActivityLog(`Selector:           ${String((serviceNode.data as any)?.selector || '<none>')}`);
};

const printIngressDescription = (ingressNode: Node, addActivityLog: (line: string) => void) => {
  const name = (ingressNode.data?.label as string) || ingressNode.id;
  addActivityLog(`Name:               ${name}`);
  addActivityLog(`Host:               ${String((ingressNode.data as any)?.ingressHost || '<none>')}`);
  addActivityLog(`BackendService:     ${String((ingressNode.data as any)?.backendServiceName || '<none>')}`);
};

const printPvcDescription = (pvcNode: Node, addActivityLog: (line: string) => void) => {
  const name = (pvcNode.data?.label as string) || pvcNode.id;
  addActivityLog(`Name:               ${name}`);
  addActivityLog(`StorageClass:       ${String((pvcNode.data as any)?.storageClass || '<none>')}`);
  addActivityLog(`Size:               ${String((pvcNode.data as any)?.storageCapacity || (pvcNode.data as any)?.size || '<none>')}`);
  addActivityLog(`AccessModes:        ${Array.isArray((pvcNode.data as any)?.accessMode) ? (pvcNode.data as any).accessMode.join(',') : '<none>'}`);
  addActivityLog(`Status:             ${String((pvcNode.data as any)?.pvcStatus || '<none>')}`);
};

const printHpaDescription = (hpaNode: Node, addActivityLog: (line: string) => void) => {
  const name = (hpaNode.data?.label as string) || hpaNode.id;
  addActivityLog(`Name:               ${name}`);
  addActivityLog(`MinReplicas:        ${String((hpaNode.data as any)?.minReplicas || HPA_DEFAULT_MIN_REPLICAS)}`);
  addActivityLog(`MaxReplicas:        ${String((hpaNode.data as any)?.maxReplicas || HPA_DEFAULT_MAX_REPLICAS)}`);
  addActivityLog(`TargetCPU:          ${String((hpaNode.data as any)?.targetCPU || HPA_DEFAULT_TARGET_CPU)}%`);
  addActivityLog(`TargetMemory:       ${String((hpaNode.data as any)?.targetMemory || '<none>')}`);
};

/**
 * Maps a raw `kubectl describe` resource type to the canvas node types it describes.
 *
 * @param typeRaw - Lowercased resource type from the describe command.
 * @returns The canvas node types that can be described.
 */
const getDescribeNodeTypes = (typeRaw: string): string[] => {
  if (typeRaw === 'pod' || typeRaw === 'po') return ['Pod'];
  if (typeRaw === 'service' || typeRaw === 'svc') return ['Service'];
  if (typeRaw === 'namespace' || typeRaw === 'ns') return ['Namespace'];
  if (typeRaw === 'ingress') return ['Ingress'];
  if (typeRaw === 'pvc') return ['PVC'];
  if (typeRaw === 'hpa') return ['HPA'];
  return ['Deployment'];
};

/**
 * Dispatches the type-specific output for a matched `kubectl describe` node.
 *
 * @param typeRaw - Lowercased resource type from the describe command.
 * @param foundNode - Matched canvas node.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @param addActivityLog - Function callback to append log lines.
 */
/**
 * Maps a raw `kubectl describe` resource type to the dedicated output printer for that type.
 */
const describeNodeTypePrinters: Record<string, (node: Node, addActivityLog: (line: string) => void) => void> = {
  namespace: printNamespaceDescription,
  ns: printNamespaceDescription,
  service: printServiceDescription,
  svc: printServiceDescription,
  ingress: printIngressDescription,
  pvc: printPvcDescription,
  hpa: printHpaDescription,
};

/**
 * Dispatches the type-specific output for a matched `kubectl describe` node.
 *
 * @param typeRaw - Lowercased resource type from the describe command.
 * @param foundNode - Matched canvas node.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @param addActivityLog - Function callback to append log lines.
 */
const printDescribeNodeByType = (
  typeRaw: string,
  foundNode: Node,
  isSimulating: boolean,
  addActivityLog: (line: string) => void
): void => {
  const print = describeNodeTypePrinters[typeRaw];
  if (print) {
    print(foundNode, addActivityLog);
  } else {
    printNodeDescription(foundNode, isSimulating, addActivityLog);
  }
};

/**
 * Sets the hovered autocomplete pod name to the described pod, clearing it after a short delay.
 *
 * @param foundNode - Matched pod node.
 */
const highlightAutocompletePodName = (foundNode: Node): void => {
  const setHoveredAutocompletePodName = useFlowStore.getState().setHoveredAutocompletePodName;
  const targetLabel = (foundNode.data?.label as string) || foundNode.id;
  setHoveredAutocompletePodName(targetLabel);

  setTimeout(() => {
    const currentHovered = useFlowStore.getState().hoveredAutocompletePodName;
    if (currentHovered === targetLabel) {
      setHoveredAutocompletePodName(null);
    }
  }, 3000);
};

/**
 * Handles 'kubectl describe <pod|po|deploy|service|namespace|ingress|pvc|hpa> <name>' commands,
 * outputting resource specifications per type (image/cpu/memory for pods/deploys, type/port for
 * services, storage details for PVCs, HPA min/max/CPU target, etc.).
 *
 * @param cmd - Raw input command string.
 * @param addActivityLog - Function callback to append log lines.
 * @param nodes - Array of active canvas nodes.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @returns True if command was matched and handled; false otherwise.
 */
export const handleDescribeCommand = (
  cmd: string,
  addActivityLog: (line: string) => void,
  nodes: Node[],
  isSimulating: boolean
): boolean => {
  const describeMatch = /^kubectl\s+describe\s+(pod|po|deploy(?:ment)?|service|svc|namespace|ns|ingress|pvc|hpa)\s+([-a-z0-9]+)/i.exec(cmd);
  if (!describeMatch) return false;

  const typeRaw = describeMatch[1].toLowerCase();
  const targetName = describeMatch[2].toLowerCase();
  const foundNode = findNodeByTargetName(nodes, targetName, getDescribeNodeTypes(typeRaw));

  if (foundNode) {
    printDescribeNodeByType(typeRaw, foundNode, isSimulating, addActivityLog);
    if (typeRaw === 'pod' || typeRaw === 'po') {
      highlightAutocompletePodName(foundNode);
    }
  } else {
    addActivityLog(`Error from server (NotFound): ${typeRaw} "${targetName}" not found`);
  }
  return true;
};
