import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import {
  getNodeResourceLimitItem,
  parseCpuQuantity,
  parseMemoryQuantity,
} from '@/lib/resourceLimitItems';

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
