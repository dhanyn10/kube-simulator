import { Node } from '@xyflow/react';
import {
  calculateDeploymentLayoutWithYoga,
  getContainerBounds,
  getContainerChildren,
  getPodLayoutMode,
  WORKLOAD_POD_CONTAINERS,
} from './deploymentYogaLayout';
import { getNodeData } from './nodeGraphHelpers';

/**
 * Positions the child Pods of a workload card with the Yoga flexbox engine.
 *
 * @param deployment - Parent workload node whose width/config drives the layout.
 * @param pods - Child Pod nodes belonging to that workload.
 * @returns New Pod node objects carrying the computed positions and sizes.
 */
export const layoutPodsInDeployment = (deployment: Node, pods: Node[]): Node[] => {
  const { laidOutPods } = calculateDeploymentLayoutWithYoga(deployment, pods);
  return laidOutPods;
};

/**
 * Snaps a workload card to the exact width taken by its Pod columns:
 * outer padding + Pod widths + gaps. The card keeps the column count that
 * currently fits, but drops any leftover width that is not used by a column.
 *
 * Grid cards always fit; vertical cards only fit when `force` is set (layout
 * mode toggles), so a deliberately widened vertical card keeps its width while
 * it is being resized.
 *
 * @param nodes Array of canvas nodes
 * @param containerId Workload container node ID
 * @param force Fit vertical cards too, not just grid cards
 * @returns Reconciled array of canvas nodes
 */
export const fitWorkloadCardToPods = (nodes: Node[], containerId: string, force = false): Node[] => {
  const container = nodes.find(n => n.id === containerId);
  if (!container?.type || !WORKLOAD_POD_CONTAINERS.has(container.type)) return nodes;

  const data = getNodeData(container);
  if (!force && getPodLayoutMode(data) !== 'grid') return nodes;

  const pods = getContainerChildren(nodes, containerId);
  if (pods.length === 0) return nodes;

  const currentWidth = container.width || container.measured?.width || 0;

  // Lay the Pods out with the width the card currently has to learn its columns.
  const laidOut = layoutPodsInDeployment({
    ...container,
    width: currentWidth,
    data: { ...data, isManuallyResized: true },
  }, pods);
  const fittedWidth = Math.max(1, Math.ceil(getContainerBounds(laidOut, data).width));
  if (Math.abs(fittedWidth - currentWidth) < 1) return nodes;

  // Re-layout at the fitted width so the Pod positions match the snapped card.
  const fittedContainer: Node = {
    ...container,
    width: fittedWidth,
    measured: { ...container.measured, width: fittedWidth },
    style: { ...container.style, width: fittedWidth },
    data: { ...(container.data as object), isManuallyResized: true },
  };
  const fittedPods = layoutPodsInDeployment(fittedContainer, pods);

  return nodes.map(n => {
    if (n.id === containerId) return fittedContainer;
    return fittedPods.find(p => p.id === n.id) || n;
  });
};
