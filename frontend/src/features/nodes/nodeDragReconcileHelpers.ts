import { Node } from '@xyflow/react';
import { resolveGlobalCollisions } from '@/features/canvas/helpers';
import type { FlowState } from '@/store/types';
import { handleDropParenting } from './nodeDragContainerHelpers';

const mergeDroppedNodeIntoState = (stateNodes: Node[], nodeId: string, finalNode: Node): Node[] => {
  return stateNodes.map((n) => {
    if (n.id !== nodeId) return n;
    return {
      ...n,
      ...finalNode,
      measured: finalNode.measured ?? n.measured,
      width: finalNode.width ?? n.width,
      height: finalNode.height ?? n.height,
      style: finalNode.style ?? n.style,
    };
  });
};

export const reconcileDroppedNode = (
  node: Node,
  finalNode: Node,
  stateNodes: Node[],
  hoveredDeploymentId: string | null,
  detachingDeploymentId: string | null,
  get: () => FlowState
): { nextNodes: Node[]; finalNode: Node } => {
  let nextNodes = mergeDroppedNodeIntoState(stateNodes, node.id, finalNode);
  let resolvedFinalNode = nextNodes.find((n) => n.id === node.id) || finalNode;

  if (!hoveredDeploymentId) {
    nextNodes = resolveGlobalCollisions(nextNodes, node.id);
    resolvedFinalNode = nextNodes.find((n) => n.id === node.id) || resolvedFinalNode;
  }

  nextNodes = handleDropParenting(node, resolvedFinalNode, nextNodes, hoveredDeploymentId, detachingDeploymentId, get);
  return { nextNodes, finalNode: resolvedFinalNode };
};
