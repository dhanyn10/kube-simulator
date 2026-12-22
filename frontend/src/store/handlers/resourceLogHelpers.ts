import type { FlowState } from '@/store/types';
import type { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { safeRandom } from '@/lib/utils';
import { pickKubeProxyRoute, resolveServiceEndpointPods } from '@/features/simulation/workerNodeHelpers';
import { TERMINAL_LOGGABLE_TYPES } from '@/constants/terminal';
import { getSyntheticLogThrottle } from '@/features/logging/logThrottle';
import { deduplicateOrAppendLogLines } from './logLineFormatting';

/**
 * Formats a live kube-proxy log line for NodePort or LoadBalancer services.
 */
export const createServiceKubeProxyLog = (node: Node, allNodes: Node[]): string | null => {
  const serviceType = node.data?.serviceType || 'ClusterIP';
  if (serviceType !== 'NodePort' && serviceType !== 'LoadBalancer') return null;

  const endpoints = resolveServiceEndpointPods(node.data?.selector as string | undefined, allNodes);
  const route = pickKubeProxyRoute(node.data, endpoints, safeRandom());
  if (!route) return null;

  const timestamp = new Date().toISOString();
  const svcName = node.data?.label || node.id;
  const prefix = `[${timestamp}] [kube-proxy] svc/${svcName}`;

  if (route.isDropped) {
    return `${prefix} externalTrafficPolicy=Local: No local endpoints on ${route.entryNode} (0/${route.endpointCount}). Packet dropped (client IP preserved).`;
  }
  if (route.isExtraHop) {
    return `${prefix} [Node Hop] Ingress on ${route.entryNode} (${route.entryNodeIp}) -> Extra hop to ${route.targetNode} (${route.targetNodeIp}) via SNAT.`;
  }
  return `${prefix} Ingress on ${route.entryNode} -> Direct local routing to ${route.targetNode} (${route.localEndpointCount}/${route.endpointCount} local endpoints, client IP preserved).`;
};

/** Options controlling how a log line is formatted. */
export interface LogLineOptions {
  hasTraffic?: boolean;
  allowAccessLogs?: boolean;
  allowWarningLogs?: boolean;
}

/** Options for generating simulated terminal log lines. */
export interface SimulateLogsOptions {
  ticks?: number;
  hasActiveInternetTraffic?: boolean;
  reachableNodeIds?: Set<string>;
}

const generateHttpAccessLogLine = (nodeName: string, point?: any): string => {
  const timestamp = new Date().toISOString();
  const paths = ['/index.html', '/api/v1/data', '/api/v1/status', '/healthz', '/metrics'];
  const path = paths[Math.floor(safeRandom() * paths.length)];
  const clientIp = `10.244.0.${Math.floor(safeRandom() * 254) + 1}`;
  const statusCode = point?.isOOM ? '503' : '200 OK';
  return `[${timestamp}] ${clientIp} - GET ${path} - ${statusCode} - ${nodeName}`;
};

/**
 * Generates continuous background log lines for a specific resource node.
 *
 * @param node Target resource node
 * @param point Optional simulation metric point
 * @param allNodes Optional list of all canvas nodes
 * @param options Optional flags controlling access log generation
 * @returns Log line string or null
 */
export const createLogLineForResource = (
  node: Node,
  point?: any,
  allNodes?: Node[],
  options?: LogLineOptions
): string | null => {
  if (node.type === 'Service') {
    return allNodes ? createServiceKubeProxyLog(node, allNodes) : null;
  }

  const timestamp = new Date().toISOString();
  const name = (node.data as K8sNodeData).label || node.id;

  const allowWarningLogs = options?.allowWarningLogs ?? (options?.allowAccessLogs ?? true);
  if (allowWarningLogs) {
    if (point?.isOOM) {
      return `[${timestamp}] [FATAL] Out of Memory (OOM) error occurred in container ${name}. Process terminated.`;
    }
    if (point?.isThrottled) {
      return `[${timestamp}] [WARNING] CPU limit reached for ${name}. Container execution throttled.`;
    }
  }

  const allowAccessLogs = options?.allowAccessLogs ?? true;
  const hasTraffic = options?.hasTraffic ?? true;
  if (allowAccessLogs && hasTraffic && safeRandom() > 0.3) {
    return generateHttpAccessLogLine(name, point);
  }

  return null;
};

/**
 * Simulates real-time continuous log streams for all loggable resources on each tick.
 *
 * Container, workload, and kube-proxy logs are written only to `terminalLogs`
 * (the Logs tab). `activityLogs` is reserved for command history and cluster
 * action events, so logs are never duplicated into the Activity tab.
 *
 * @param nodes Current nodes
 * @param metrics Current simulation metrics
 * @param set Store state setter
 * @param options Optional flags and active internet state to throttle synthetic access logs
 */
export const simulateAllResourceLogs = (
  nodes: Node[],
  metrics: Record<string, any[]>,
  set: (partial: Partial<FlowState> | ((state: FlowState) => Partial<FlowState>)) => void,
  options?: SimulateLogsOptions
) => {
  const allowAccessLogs = options?.ticks === undefined || options.ticks % 10 === 0;
  const allowWarningLogs = options?.ticks === undefined || options.ticks % 10 === 0;
  if (!allowAccessLogs && !allowWarningLogs) {
    return;
  }

  const loggableNodes = nodes.filter(n => TERMINAL_LOGGABLE_TYPES.has(n.type));
  if (loggableNodes.length === 0) return;

  const newLogEntries: Record<string, string[]> = {};
  const hasActiveInternet = options?.hasActiveInternetTraffic ?? true;
  const throttle = getSyntheticLogThrottle();
  const nowMs = Date.now();

  for (const node of loggableNodes) {
    const metricKey = node.parentId || node.id;
    const points = metrics[metricKey] || [];
    const lastPoint = points.at(-1);

    const logLine = createLogLineForResource(node, lastPoint, nodes, {
      hasTraffic: hasActiveInternet,
      allowAccessLogs,
      allowWarningLogs,
    });

    if (!logLine) continue;

    // Time-based throttle for the UI feed only: identical replays are coalesced
    // to at most one line per window. Distinct messages and warn/error lines
    // always pass. The audit trail is untouched (synthetic logs are not audited).
    const decision = throttle.shouldEmit(node.id, logLine, nowMs);
    if (!decision.emit) continue;

    const annotated = decision.suppressedDelta > 0
      ? `${logLine} (+${decision.suppressedDelta} suppressed)`
      : logLine;
    newLogEntries[node.id] = [annotated];
  }

  if (Object.keys(newLogEntries).length > 0) {
    set((state) => {
      const updatedTerminalLogs = { ...state.terminalLogs };
      for (const [id, lines] of Object.entries(newLogEntries)) {
        const existing = updatedTerminalLogs[id] || [];
        updatedTerminalLogs[id] = deduplicateOrAppendLogLines(existing, lines).slice(-150);
      }
      return { terminalLogs: updatedTerminalLogs };
    });
  }
};
