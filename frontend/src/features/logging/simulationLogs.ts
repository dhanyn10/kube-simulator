/** Activity and terminal log builders used by the simulation lifecycle and tick. */

import type { Node } from '@xyflow/react';
import type { FlowStateSetter } from '@/store/ui/simulationTypes';
import { getBackendGateway } from '@/gateway';

const K8S_RESOURCE_TYPES = new Set([
  'Deployment', 'ReplicaSet', 'Pod', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret',
]);

const WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

/** Returns the Kubernetes API group suffix used in activity log lines. */
export const getResourceGroup = (type: string): string => {
  if (WORKLOAD_TYPES.has(type)) return '.apps';
  if (type === 'Ingress') return '.networking.k8s.io';
  if (type === 'HPA') return '.autoscaling';
  return '';
};

/** Builds the `kubectl apply` activity log shown when a simulation starts fresh. */
export const buildInitialActivity = (nodes: Node[]): string[] => {
  const initialActivity = ['$ kubectl apply -f k8s-manifest.yaml'];
  const k8sResources = nodes.filter((node) => K8S_RESOURCE_TYPES.has(node.type));

  if (k8sResources.length > 0) {
    for (const node of k8sResources) {
      const group = getResourceGroup(node.type);
      const label = node.data.label || node.id;
      initialActivity.push(`${node.type.toLowerCase()}${group}/${label} created`);
    }
  } else {
    initialActivity.push('No resources defined in the canvas.');
  }

  initialActivity.push(
    '$ kubectl get pods -w',
    `${'NAME'.padEnd(38)} READY   STATUS              RESTARTS   AGE`,
  );

  return initialActivity;
};

/** Seeds per-resource terminal logs shown when a simulation starts fresh. */
export const buildInitialTerminalLogs = (nodes: Node[]): Record<string, string[]> => {
  const logs: Record<string, string[]> = {};

  for (const node of nodes) {
    if (WORKLOAD_TYPES.has(node.type) || node.type === 'Pod') {
      const name = node.data.label || node.id;
      const image = node.data.image || 'nginx:latest';
      logs[node.id] = [
        `$ kubectl logs ${node.type.toLowerCase()}/${name} -f`,
        `Initializing container for ${name}...`,
        `Pulling image "${image}"...`,
        `Successfully pulled image "${image}" in 1.45s`,
        'Creating container...',
        'Started container!',
        'Server is now listening on port 80/tcp',
        '[INFO] Application instance is healthy and ready to accept traffic.',
      ];
    } else if (node.type === 'Service') {
      const name = node.data.label || node.id;
      const serviceType = node.data.serviceType || 'ClusterIP';
      logs[node.id] = [
        `$ kubectl logs svc/${name} [kube-proxy]`,
        `[kube-proxy] Watching service ${name} (${serviceType})...`,
        '[kube-proxy] Initialized proxy iptables / ipvs rules.',
      ];
    }
  }

  return logs;
};

/** Builds the `kubectl delete` activity log shown when a simulation stops. */
export const buildStopActivity = (nodes: Node[]): string[] => {
  const lines = ['$ kubectl delete -f k8s-manifest.yaml'];

  for (const node of nodes.filter((candidate) => K8S_RESOURCE_TYPES.has(candidate.type))) {
    const group = getResourceGroup(node.type);
    const label = node.data.label || node.id;
    lines.push(`${node.type.toLowerCase()}${group}/${label} deleted`);
  }

  return lines;
};

/**
 * Writes lifecycle activity lines to the backend audit trail. The simulation
 * start is already audited through the dispatched `kubectl apply`, so this is
 * used only for events not covered by a terminal command (stop, status ticks).
 */
const auditActivityLines = (lines: string[], actor: string): void => {
  const gateway = getBackendGateway();
  for (const line of lines) {
    gateway.writeLogFields('history', 'info', line, {
      id: crypto.randomUUID(),
      actor,
    }).catch(() => {});
  }
};

/** Appends log lines while keeping the activity feed bounded. */
export const appendActivityLines = (set: FlowStateSetter, lines: string[], actor = ''): void => {
  auditActivityLines(lines, actor);
  set((state) => ({
    activityLogs: [...state.activityLogs, ...lines].slice(-200),
  }));
};

/** Appends pod creation progress lines on the first three simulation ticks. */
export const handleTicksActivityLogs = (
  ticks: number,
  workloads: Node[],
  set: FlowStateSetter,
  actor = '',
): void => {
  if (ticks > 3) return;

  const statuses: Record<number, string> = {
    1: 'Pending             0          1s',
    2: 'ContainerCreating   0          2s',
    3: 'Running             0          3s',
  };
  const status = statuses[ticks];
  if (!status) return;

  const lines = workloads.map((workload) => {
    const name = workload.data.label || workload.id;
    return `${String(name).padEnd(38)} 0/1     ${status}`;
  });
  auditActivityLines(lines, actor);
  set((state) => ({ activityLogs: [...state.activityLogs, ...lines] }));
};
