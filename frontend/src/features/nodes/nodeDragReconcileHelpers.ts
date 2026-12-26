import { Node } from '@xyflow/react';
import { resolveGlobalCollisions } from '@/features/canvas/helpers';
import type { FlowState } from '@/store/types';
import { handleDropParenting } from './nodeDragContainerHelpers';

const mergeDroppedNodeIntoState = (stateNodes: Node[], nodeId: string, finalNode: Node): Node[] => {
  return stateNodes.map((existingNode) => {
    if (existingNode.id !== nodeId) return existingNode;
    return {
      ...existingNode,
      ...finalNode,
      measured: finalNode.measured ?? existingNode.measured,
      width: finalNode.width ?? existingNode.width,
      height: finalNode.height ?? existingNode.height,
      style: finalNode.style ?? existingNode.style,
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
  let resolvedFinalNode = nextNodes.find((existingNode) => existingNode.id === node.id) || finalNode;

  if (!hoveredDeploymentId) {
    nextNodes = resolveGlobalCollisions(nextNodes, node.id);
    resolvedFinalNode = nextNodes.find((existingNode) => existingNode.id === node.id) || resolvedFinalNode;
  }

  nextNodes = handleDropParenting(node, resolvedFinalNode, nextNodes, hoveredDeploymentId, detachingDeploymentId, get);
  return { nextNodes, finalNode: resolvedFinalNode };
};
