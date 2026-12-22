import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { getPodSpacing } from '@/features/canvas/layoutHelpers';
import {
  CONTAINER_HORIZONTAL_PADDING,
  getPodLayoutMode,
  getPodLayoutWidth,
} from './containerLayoutMetrics';

/** Inputs for the non-Yoga fallback pod layout algorithm. */
export interface FallbackLayoutConfig {
  pods: Node[];
  paddingX: number;
  paddingY: number;
  bottomPadding: number;
  minHeight: number;
  deploymentWidth: number;
  data: K8sNodeData;
  deployment: Node;
}

const getFallbackGridColumns = (
  pods: Node[],
  data: K8sNodeData,
  deploymentWidth: number
) => {
  if (pods.length === 0) return 1;
  const gap = getPodSpacing();
  const innerWidth = Math.max(1, deploymentWidth - CONTAINER_HORIZONTAL_PADDING * 2);
  const widestPod = Math.max(1, ...pods.map(pod => getPodLayoutWidth(pod, data)));
  return Math.max(1, Math.floor((innerWidth + gap) / (widestPod + gap)));
};

const getFallbackRowHeights = (pods: Node[], data: K8sNodeData, columns: number) => {
  const rowHeights: number[] = [];
  pods.forEach((pod, idx) => {
    const row = Math.floor(idx / columns);
    const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
    const height = getPodMinimumSize(podData, data).height;
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, height);
  });
  return rowHeights;
};

const getFallbackRowTops = (rowHeights: number[], paddingY: number, gap: number) => {
  let rowY = paddingY;
  return rowHeights.map((height, row) => {
    const top = rowY;
    rowY += height + (row < rowHeights.length - 1 ? gap : 0);
    return top;
  });
};

/**
 * Fallback layout calculation when Yoga engine instance is not available synchronously.
 */
export const calculateFallbackLayout = (config: FallbackLayoutConfig) => {
  const { pods, paddingX, paddingY, bottomPadding, minHeight, deploymentWidth, data, deployment } = config;
  const isGrid = getPodLayoutMode(data) === 'grid';
  const gap = getPodSpacing();
  const columns = isGrid ? getFallbackGridColumns(pods, data, deploymentWidth) : 1;
  const rowHeights = isGrid ? getFallbackRowHeights(pods, data, columns) : [];
  const rowTops = isGrid ? getFallbackRowTops(rowHeights, paddingY, gap) : [];
  const columnWidth = isGrid
    ? Math.max(1, ...pods.map(pod => getPodLayoutWidth(pod, data)))
    : 0;

  let currentY = paddingY;
  const laidOutPods = pods.map((pod, idx) => {
    const podData = (pod.data as unknown as K8sNodeData) || ({} as K8sNodeData);
    const minSize = getPodMinimumSize(podData, data);
    const podW = getPodLayoutWidth(pod, data);
    const isMegaPod = getPodReplicaInfo(podData).isMegaPod;
    const podH = minSize.height;

    const pos = isGrid
      ? {
        x: paddingX + (idx % columns) * (columnWidth + gap),
        y: rowTops[Math.floor(idx / columns)],
      }
      : { x: paddingX, y: currentY };
    const isLastPod = idx === pods.length - 1;
    const spacing = isLastPod ? 0 : getPodSpacing(isMegaPod);
    if (!isGrid) currentY += podH + spacing;

    const cleanStyle = { ...pod.style };
    delete (cleanStyle as any).height;

    return {
      ...pod,
      width: podW,
      height: podH,
      measured: { width: podW, height: podH },
      style: {
        ...cleanStyle,
        width: podW,
        minHeight: Math.max(Number((pod.style as any)?.minHeight) || 0, minSize.height),
      },
      position: pos,
    };
  });

  const lastRowIndex = rowHeights.length - 1;
  let gridBottom = minHeight;
  if (lastRowIndex >= 0) {
    const lastRowTop = rowTops[lastRowIndex];
    const lastRowHeight = rowHeights[lastRowIndex];
    gridBottom = lastRowTop + lastRowHeight + bottomPadding;
  }
  const contentHeight = isGrid ? gridBottom : currentY + bottomPadding;
  const calculatedHeight = pods.length === 0 ? minHeight : contentHeight;
  const width = data.isManuallyResized ? Math.max(deploymentWidth, deployment.width || minHeight) : deploymentWidth;
  const height = data.isManuallyResized ? Math.max(calculatedHeight, deployment.height || minHeight) : calculatedHeight;

  return { width, height, laidOutPods };
};
