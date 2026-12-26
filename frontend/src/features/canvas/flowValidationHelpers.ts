import type { Edge } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import { getConnectionError } from '@/constants/connections';
import { checkPvcTopologyError } from './flowConnectionSyncHelpers';

/**
 * Creates a `validateEdge` action bound to a flow store getter.
 *
 * @param get - Zustand getter.
 * @returns A function validating a single edge against connection and PVC topology rules.
 */
export const createValidateEdge =
  (get: () => FlowState) =>
  (edge: Edge): Edge => {
    const { nodes, edges } = get();
    const sourceNode = nodes.find((node) => node.id === edge.source);
    const targetNode = nodes.find((node) => node.id === edge.target);
    if (!sourceNode || !targetNode) return edge;

    const sourceNamespace = resolveNodeNamespace(sourceNode, nodes);
    const targetNamespace = resolveNodeNamespace(targetNode, nodes);
    let error = getConnectionError(
      sourceNode.type || '',
      targetNode.type || '',
      sourceNode.data,
      targetNode.data,
      sourceNamespace,
      targetNamespace
    );
    if (!error) {
      error = checkPvcTopologyError(edge, sourceNode, targetNode, nodes, edges);
    }
    return {
      ...edge,
      data: { ...edge.data, validationError: error },
    };
  };
