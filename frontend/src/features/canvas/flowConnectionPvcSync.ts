import type { Edge, Node } from '@xyflow/react';
import { checkPvcTemplateTopologyConflict } from '@/constants/connections';

const getConnectedPvcEndpoint = (
  edge: Edge,
  pvcId: string,
  workloadId: string
): string | null => {
  if (edge.source === pvcId && edge.target !== workloadId) {
    return edge.target;
  }
  if (edge.target === pvcId && edge.source !== workloadId) {
    return edge.source;
  }
  return null;
};

const collectExistingPvcWorkloads = (
  currentEdgeId: string | undefined,
  pvcId: string,
  workloadId: string,
  nodes: Node[],
  edges: Edge[]
): Node[] => {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const workloads: Node[] = [];

  for (const edge of edges) {
    if (edge.id === currentEdgeId) continue;
    const otherId = getConnectedPvcEndpoint(edge, pvcId, workloadId);
    if (!otherId) continue;
    const node = nodeMap.get(otherId);
    if (node) {
      workloads.push(node);
    }
  }

  return workloads;
};

/**
 * Validates the PVC topology for a new edge connection: when neither endpoint is a PVC,
 * returns null. Otherwise derives the PVC/workload pair and returns an error string when
 * the pair is invalid (e.g. Multi-Attach / Cross-Namespace Binding / Volume Claim Template
 * conflicts), or null when topology is valid.
 *
 * @param edge - The new edge being connected.
 * @param sourceNode - Source node of the edge.
 * @param targetNode - Target node of the edge.
 * @param nodes - All canvas nodes.
 * @param edges - All canvas edges.
 * @returns Error message string or null when no topology error.
 */
export const checkPvcTopologyError = (
  edge: Edge,
  sourceNode: Node,
  targetNode: Node,
  nodes: Node[],
  edges: Edge[]
): string | null => {
  if (sourceNode.type !== 'PVC' && targetNode.type !== 'PVC') {
    return null;
  }

  const isSourcePvc = sourceNode.type === 'PVC';
  const pvcNode = isSourcePvc ? sourceNode : targetNode;
  const workloadNode = isSourcePvc ? targetNode : sourceNode;

  const existingWorkloads = collectExistingPvcWorkloads(
    edge.id,
    pvcNode.id,
    workloadNode.id,
    nodes,
    edges
  );

  return checkPvcTemplateTopologyConflict(pvcNode, workloadNode, existingWorkloads);
};
