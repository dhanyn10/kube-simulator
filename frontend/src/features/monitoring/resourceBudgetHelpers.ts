import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import {
  getNodeResourceLimitItem,
  parseCpuQuantity,
  parseMemoryQuantity,
} from '@/features/workload/resourceLimitItems';

const getLibraryItems = (): K8sResourceLimitItem[] => useFlowStore.getState().savedResourceLimits;

/**
 * Calculates aggregated CPU and Memory request/limit resource totals and flags missing limits across workload canvas nodes.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns Object containing calculated CPU requests/limits, Memory requests/limits, and a missing limit flag.
 */
export interface WorkloadResourceTotals {
  cpuReq: number;
  memReq: number;
  cpuLim: number;
  memLim: number;
  hasMissingLimits: boolean;
  totalPodCount: number;
  constrainedPodCount: number;
  totalCpuLimMilli: number;
  totalMemLimMiB: number;
}

export interface WorkloadLimitMetrics {
  totalPodCount: number;
  constrainedPodCount: number;
  totalCpuLimMilli: number;
  totalMemLimMiB: number;
}

/**
 * Aggregates replica-weighted CPU and memory limit totals for workload nodes.
 *
 * Only top-level `Deployment`/`ReplicaSet`/`StatefulSet`/`Pod` nodes are counted;
 * Pods nested in a controller are skipped so their replicas are not counted
 * twice. Limits are resolved from the node's resource-limit item.
 *
 * @param nodes - Canvas nodes to scan.
 * @returns Total Pod count, how many of them carry a CPU or memory limit, and the
 * summed CPU (millicores) and memory (MiB) limits.
 * @remarks Replicas default to 1 when a node does not specify a count.
 */
export const calculateWorkloadLimitMetrics = (nodes: any[]): WorkloadLimitMetrics => {
  return nodes.reduce(
    (acc, nodeItem) => {
      if (!['Deployment', 'Pod', 'ReplicaSet', 'StatefulSet'].includes(nodeItem.type || '')) {
        return acc;
      }

      const data = nodeItem.data as K8sNodeData;
      const replicas = data.replicas || 1;

      if (nodeItem.parentId) {
        const parentNode = nodes.find((node) => node.id === nodeItem.parentId);
        if (['Deployment', 'ReplicaSet', 'StatefulSet'].includes(parentNode?.type ?? '')) {
          return acc;
        }
      }

      const limit = getNodeResourceLimitItem(data, getLibraryItems());
      const hasCpuLim = Boolean(limit?.cpuLimit);
      const hasMemLim = Boolean(limit?.memoryLimit);
      const parsedCpuLim = limit?.cpuLimit ? parseCpuQuantity(limit.cpuLimit).value ?? 0 : 0;
      const parsedMemLim = limit?.memoryLimit ? parseMemoryQuantity(limit.memoryLimit).value ?? 0 : 0;
      const isConstrained = hasCpuLim || hasMemLim;

      return {
        totalPodCount: acc.totalPodCount + replicas,
        constrainedPodCount: acc.constrainedPodCount + (isConstrained ? replicas : 0),
        totalCpuLimMilli: acc.totalCpuLimMilli + parsedCpuLim * replicas,
        totalMemLimMiB: acc.totalMemLimMiB + parsedMemLim * replicas,
      };
    },
    { totalPodCount: 0, constrainedPodCount: 0, totalCpuLimMilli: 0, totalMemLimMiB: 0 }
  );
};

/**
 * Sums replica-weighted CPU and memory requests and limits across workload nodes.
 *
 * Only top-level `Deployment`/`ReplicaSet`/`StatefulSet`/`Pod` nodes are counted,
 * so Pods nested in a controller are not double-counted. A missing request falls
 * back to the limit, and a missing limit falls back to the request.
 *
 * @param nodes - Canvas nodes to scan.
 * @returns CPU/memory request and limit totals (millicores and MiB) plus a flag
 * telling whether any counted workload lacks a CPU or memory limit.
 */
export const calculateResourceTotals = (nodes: any[]) => {
  return nodes.reduce(
    (totalsAccumulator, nodeItem) => {
      if (!['Deployment', 'Pod', 'ReplicaSet', 'StatefulSet'].includes(nodeItem.type || '')) {
        return totalsAccumulator;
      }

      const data = nodeItem.data as K8sNodeData;
      const replicas = data.replicas || 1;

      if (nodeItem.parentId) {
        const parentNode = nodes.find((node) => node.id === nodeItem.parentId);
        if (['Deployment', 'ReplicaSet', 'StatefulSet'].includes(parentNode?.type ?? '')) {
          return totalsAccumulator;
        }
      }

      const limit = getNodeResourceLimitItem(data, getLibraryItems());
      const cpuReqValue = limit?.cpuRequest ?? limit?.cpuLimit;
      const memReqValue = limit?.memoryRequest ?? limit?.memoryLimit;
      const cpuReq = cpuReqValue ? parseCpuQuantity(cpuReqValue).value ?? 0 : 0;
      const memReq = memReqValue ? parseMemoryQuantity(memReqValue).value ?? 0 : 0;
      const cpuLim = limit?.cpuLimit ? parseCpuQuantity(limit.cpuLimit).value ?? cpuReq : cpuReq;
      const memLim = limit?.memoryLimit ? parseMemoryQuantity(limit.memoryLimit).value ?? memReq : memReq;

      return {
        cpuReq: totalsAccumulator.cpuReq + cpuReq * replicas,
        memReq: totalsAccumulator.memReq + memReq * replicas,
        cpuLim: totalsAccumulator.cpuLim + cpuLim * replicas,
        memLim: totalsAccumulator.memLim + memLim * replicas,
        hasMissingLimits: totalsAccumulator.hasMissingLimits || (!limit?.cpuLimit || !limit?.memoryLimit),
      };
    },
    { cpuReq: 0, memReq: 0, cpuLim: 0, memLim: 0, hasMissingLimits: false }
  );
};
