import { Node } from '@xyflow/react';
import { getEffectiveSize } from './nodeSizeHelpers';

// Helper to get bounding box info for collision resolution
const getBoundingBox = (node: Node) => {
  const size = getEffectiveSize(node);
  return {
    x: node.position.x,
    y: node.position.y,
    width: size.width,
    height: size.height,
    centerX: node.position.x + size.width / 2,
    centerY: node.position.y + size.height / 2
  };
};

const getCrossAxisProps = (axis: 'x' | 'y') => {
  return axis === 'x'
    ? ({ cross: 'y', centerKey: 'centerY', sizeKey: 'height' } as const)
    : ({ cross: 'x', centerKey: 'centerX', sizeKey: 'width' } as const);
};

// Helper to apply overlap resolution for a specific axis
const applyOverlapResolution = (
  nodeA: Node,
  nodeB: Node,
  bounds: { a: any; b: any },
  axis: 'x' | 'y',
  dist: number,
  fixedNodeId?: string,
  padding = 32
) => {
  const isX = axis === 'x';
  const sizeA = isX ? bounds.a.width : bounds.a.height;
  const sizeB = isX ? bounds.b.width : bounds.b.height;
  const overlapDist = (sizeA + sizeB) / 2 + padding - Math.abs(dist);
  const dir = dist >= 0 ? 1 : -1;

  const { cross, centerKey, sizeKey } = getCrossAxisProps(axis);

  if (nodeA.id === fixedNodeId) {
    nodeB.position[axis] += overlapDist * dir;
    nodeB.position[cross] = bounds.a[centerKey] - bounds.b[sizeKey] / 2;
  } else if (nodeB.id === fixedNodeId) {
    nodeA.position[axis] -= overlapDist * dir;
    nodeA.position[cross] = bounds.b[centerKey] - bounds.a[sizeKey] / 2;
  } else {
    nodeA.position[axis] -= (overlapDist / 2) * dir;
    nodeB.position[axis] += (overlapDist / 2) * dir;
    const midCross = (bounds.a[centerKey] + bounds.b[centerKey]) / 2;
    nodeA.position[cross] = midCross - bounds.a[sizeKey] / 2;
    nodeB.position[cross] = midCross - bounds.b[sizeKey] / 2;
  }
};

const resolvePairOverlap = (nodeA: Node, nodeB: Node, fixedNodeId?: string, padding = 32): boolean => {
  const bA = getBoundingBox(nodeA);
  const bB = getBoundingBox(nodeB);

  const isOverlapping = bA.x < bB.x + bB.width + padding && bA.x + bA.width + padding > bB.x &&
                        bA.y < bB.y + bB.height + padding && bA.y + bA.height + padding > bB.y;
  if (!isOverlapping) return false;

  const centerOffsetX = bB.centerX - bA.centerX;
  const centerOffsetY = bB.centerY - bA.centerY;

  if (Math.abs(centerOffsetX) > Math.abs(centerOffsetY)) {
    applyOverlapResolution(nodeA, nodeB, { a: bA, b: bB }, 'x', centerOffsetX, fixedNodeId, padding);
  } else {
    applyOverlapResolution(nodeA, nodeB, { a: bA, b: bB }, 'y', centerOffsetY, fixedNodeId, padding);
  }
  return true;
};

// Helper to group nodes by their parent ID, storing node references directly
const groupNodesByParent = (nodes: Node[]) => {
  const groups = new Map<string | undefined, Node[]>();
  for (const node of nodes) {
    const parentId = node.parentId;
    const group = groups.get(parentId);
    if (group) group.push(node);
    else groups.set(parentId, [node]);
  }
  return groups;
};

// Helper to resolve collisions between siblings within a single group
const resolveCollisionsInGroup = (siblings: Node[], padding: number, fixedNodeId?: string): boolean => {
  let detected = false;
  for (let firstIndex = 0; firstIndex < siblings.length; firstIndex++) {
    for (let secondIndex = firstIndex + 1; secondIndex < siblings.length; secondIndex++) {
      if (resolvePairOverlap(siblings[firstIndex], siblings[secondIndex], fixedNodeId, padding)) {
        detected = true;
      }
    }
  }
  return detected;
};

// Helper to perform a single iteration of global collision resolution
const performCollisionIteration = (nextNodes: Node[], padding: number, fixedNodeId?: string): boolean => {
  let anyCollision = false;
  const groups = groupNodesByParent(nextNodes);
  let nodeById: Map<string, Node> | undefined;

  for (const [parentId, siblingNodes] of groups.entries()) {
    if (siblingNodes.length < 2) continue;
    if (parentId) {
      nodeById ??= new Map(nextNodes.map((node) => [node.id, node]));
      const parentNode = nodeById.get(parentId);
      // Skip containers that manage their own internal layout (Pods in Deployments)
      if (parentNode?.type === 'Deployment' || parentNode?.type === 'StatefulSet' || parentNode?.type === 'ReplicaSet' || parentNode?.type === 'PodGroup') continue;
    }

    if (resolveCollisionsInGroup(siblingNodes, padding, fixedNodeId)) {
      anyCollision = true;
    }
  }
  return anyCollision;
};

/** Nudges overlapping nodes apart while keeping the given node fixed. */
export const resolveGlobalCollisions = (nodes: Node[], fixedNodeId?: string, iterations = 3): Node[] => {
  let nextNodes = nodes.map((node) => ({ ...node, position: { ...node.position } }));
  const PADDING = 32;

  for (let iteration = 0; iteration < iterations; iteration++) {
    if (!performCollisionIteration(nextNodes, PADDING, fixedNodeId)) break;
  }
  return nextNodes;
};
