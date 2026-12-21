import { Node } from '@xyflow/react';
import { getPodDisplayStatus } from '../log/nodeLookup';

/**
 * Handles the 'kubectl get pods' command by printing all workload pods present on the canvas.
 *
 * @param addActivityLog - Function callback to append a log line to terminal history.
 * @param nodes - Array of active React Flow canvas nodes.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 */
export const handleGetPods = (addActivityLog: (line: string) => void, nodes: Node[], isSimulating: boolean) => {
  const workloads = nodes.filter(n => n.type === 'Pod' || n.type === 'Deployment' || n.type === 'ReplicaSet');
  if (workloads.length === 0) {
    addActivityLog('No pods or workloads found on the canvas.');
    return;
  }
  addActivityLog(`${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`);
  workloads.forEach(w => {
    const name = (w.data?.label as string) || w.id;
    const { ready, displayStatus } = getPodDisplayStatus(w.data?.status as string, isSimulating);
    addActivityLog(`${String(name).padEnd(38)} ${ready.padEnd(7)} ${displayStatus.padEnd(19)} 0          45s`);
  });
};

/**
 * Handles the 'kubectl get deployments' command by printing all deployment workloads on the canvas.
 *
 * @param addActivityLog - Function callback to append a log line to terminal history.
 * @param nodes - Array of active React Flow canvas nodes.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 */
export const handleGetDeployments = (addActivityLog: (line: string) => void, nodes: Node[], isSimulating: boolean) => {
  const deploys = nodes.filter(n => n.type === 'Deployment');
  if (deploys.length === 0) {
    addActivityLog('No deployments found on the canvas.');
    return;
  }
  addActivityLog(`${"NAME".padEnd(30)} READY   UP-TO-DATE   AVAILABLE   AGE`);
  deploys.forEach(d => {
    const name = (d.data?.label as string) || d.id;
    const replicas = (d.data?.replicas as number) || 1;
    const status = isSimulating ? `${replicas}/${replicas}` : `0/${replicas}`;
    addActivityLog(`${String(name).padEnd(30)} ${status.padEnd(7)} ${String(replicas).padEnd(12)} ${String(isSimulating ? replicas : 0).padEnd(11)} 2m`);
  });
};

/**
 * Handles the 'kubectl get namespaces' command by printing all Namespace resources on the canvas.
 */
export const handleGetNamespaces = (addActivityLog: (line: string) => void, nodes: Node[]) => {
  const namespaces = nodes.filter(n => n.type === 'Namespace');
  if (namespaces.length === 0) {
    addActivityLog('No namespaces found on the canvas.');
    return;
  }
  addActivityLog(`${'NAME'.padEnd(38)} STATUS`);
  namespaces.forEach((namespaceNode) => {
    const name = String(namespaceNode.data?.label || namespaceNode.id);
    addActivityLog(`${name.padEnd(38)} ${String(namespaceNode.data?.status || 'Active')}`);
  });
};

/**
 * Handles the 'kubectl get statefulsets' command by printing all StatefulSet workloads on the canvas.
 */
export const handleGetStatefulSets = (addActivityLog: (line: string) => void, nodes: Node[], isSimulating: boolean) => {
  const statefulSets = nodes.filter(n => n.type === 'StatefulSet');
  if (statefulSets.length === 0) {
    addActivityLog('No statefulsets found on the canvas.');
    return;
  }
  addActivityLog(`${"NAME".padEnd(30)} READY   UP-TO-DATE   AVAILABLE   AGE`);
  statefulSets.forEach((statefulSet) => {
    const name = (statefulSet.data?.label as string) || statefulSet.id;
    const replicas = (statefulSet.data?.replicas as number) || 1;
    const status = isSimulating ? `${replicas}/${replicas}` : `0/${replicas}`;
    addActivityLog(`${String(name).padEnd(30)} ${status.padEnd(7)} ${String(replicas).padEnd(12)} ${String(isSimulating ? replicas : 0).padEnd(11)} 2m`);
  });
};

/**
 * Handles the 'kubectl get pvcs' command by printing all PersistentVolumeClaims on the canvas.
 */
export const handleGetPvcs = (addActivityLog: (line: string) => void, nodes: Node[]) => {
  const pvcs = nodes.filter(n => n.type === 'PVC');
  if (pvcs.length === 0) {
    addActivityLog('No persistentvolumeclaims found on the canvas.');
    return;
  }
  addActivityLog(`${'NAME'.padEnd(38)} SIZE    STATUS    ACCESSMODES`);
  pvcs.forEach((pvc) => {
    const name = String(pvc.data?.label || pvc.id);
    const size = String(pvc.data?.storageCapacity || pvc.data?.size || '-');
    const status = String(pvc.data?.pvcStatus || '-');
    const modes = Array.isArray(pvc.data?.accessMode) ? pvc.data.accessMode.join(',') : '-';
    addActivityLog(`${String(name).padEnd(38)} ${size.padEnd(8)} ${status.padEnd(9)} ${modes}`);
  });
};

/**
 * Handles the 'kubectl get services' command by printing all service resources on the canvas.
 *
 * @param addActivityLog - Function callback to append a log line to terminal history.
 * @param nodes - Array of active React Flow canvas nodes.
 */
export const handleGetServices = (addActivityLog: (line: string) => void, nodes: Node[]) => {
  const svcs = nodes.filter(n => n.type === 'Service');
  if (svcs.length === 0) {
    addActivityLog('No services found on the canvas.');
    return;
  }
  addActivityLog(`${"NAME".padEnd(30)} TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)`);
  svcs.forEach(s => {
    const name = (s.data?.label as string) || s.id;
    const port = (s.data?.port as number) || 80;
    addActivityLog(`${String(name).padEnd(30)} ClusterIP   10.96.4.52   <none>        ${port}/TCP`);
  });
};

/**
 * Dispatches 'kubectl get <resource>' sub-commands (pods, deployments, services,
 * namespaces, statefulsets, and pvcs) by filtering canvas nodes by type and printing
 * their status tables via the dedicated handlers.
 *
 * @param cmdLower - Normalized lowercase CLI command string.
 * @param addActivityLog - Function callback to append log lines.
 * @param nodes - Array of active canvas nodes.
 * @param isSimulating - Flag indicating whether simulation loop is actively running.
 * @returns True if a handler matched and handled; false otherwise.
 */
export const handleGetCommands = (
  cmdLower: string,
  addActivityLog: (line: string) => void,
  nodes: Node[],
  isSimulating: boolean
): boolean => {
  const isPodGet = ['kubectl get pods', 'kubectl get pod', 'kubectl get pods -w', 'kubectl get pod -w'].includes(cmdLower);
  if (isPodGet) {
    handleGetPods(addActivityLog, nodes, isSimulating);
    return true;
  }

  const isDeployGet = ['kubectl get deployments', 'kubectl get deployment', 'kubectl get deploy'].includes(cmdLower);
  if (isDeployGet) {
    handleGetDeployments(addActivityLog, nodes, isSimulating);
    return true;
  }

  const isSvcGet = ['kubectl get services', 'kubectl get service', 'kubectl get svc'].includes(cmdLower);
  if (isSvcGet) {
    handleGetServices(addActivityLog, nodes);
    return true;
  }

  const isNamespaceGet = ['kubectl get namespaces', 'kubectl get namespace', 'kubectl get ns'].includes(cmdLower);
  if (isNamespaceGet) {
    handleGetNamespaces(addActivityLog, nodes);
    return true;
  }

  const isStatefulSetGet = ['kubectl get statefulsets', 'kubectl get statefulset', 'kubectl get sts'].includes(cmdLower);
  if (isStatefulSetGet) {
    handleGetStatefulSets(addActivityLog, nodes, isSimulating);
    return true;
  }

  const isPvcGet = ['kubectl get pvcs', 'kubectl get pvc'].includes(cmdLower);
  if (isPvcGet) {
    handleGetPvcs(addActivityLog, nodes);
    return true;
  }

  return false;
};
