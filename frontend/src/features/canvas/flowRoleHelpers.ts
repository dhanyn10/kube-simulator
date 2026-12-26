import type { Edge, Node } from '@xyflow/react';

const NODE_TYPE_TO_RESOURCE: Record<string, string> = {
  Pod: 'pods',
  Service: 'services',
  PVC: 'persistentvolumeclaims',
  ConfigMap: 'configmaps',
  Secret: 'secrets',
  ReplicaSet: 'replicasets',
  StatefulSet: 'statefulsets',
};

const getDerivedResourcesForNode = (containerNode: Node, nodes: Node[], derivedResourcesSet: Set<string>) => {
  if (containerNode.type === 'Deployment' || containerNode.type === 'StatefulSet') {
    derivedResourcesSet.add(containerNode.type === 'StatefulSet' ? 'statefulsets' : 'deployments');
    const childNodes = nodes.filter((childNode) => childNode.parentId === containerNode.id);
    if (childNodes.length > 0 || ((containerNode.data?.replicas as number) || 0) > 0) {
      derivedResourcesSet.add('pods');
    }
    return;
  }
  const resourceName = containerNode.type ? NODE_TYPE_TO_RESOURCE[containerNode.type] : undefined;
  if (resourceName) {
    derivedResourcesSet.add(resourceName);
  }
};

const getConnectedNodesForRole = (roleNodeId: string, nodes: Node[], edges: Edge[]): Node[] => {
  const connectedNodeIds = new Set<string>();
  edges.forEach((edge) => {
    if (edge.source === roleNodeId) connectedNodeIds.add(edge.target);
    else if (edge.target === roleNodeId) connectedNodeIds.add(edge.source);
  });
  return nodes.filter((node) => connectedNodeIds.has(node.id));
};

/**
 * Derives RBAC rules for Role nodes by inspecting the nodes connected to each Role
 * (via edges) and collecting derived resources with `getDerivedResourcesForNode`.
 * Returns a new nodes array when any rule changed; otherwise the input array.
 *
 * @param nodes - Current canvas nodes.
 * @param edges - Current canvas edges.
 * @returns Updated nodes array.
 */
export const syncRoleRulesFromConnections = (nodes: Node[], edges: Edge[]): Node[] => {
  const roleNodes = nodes.filter((node) => node.type === 'Role');
  if (roleNodes.length === 0) return nodes;

  let hasChanges = false;
  const updatedNodes = nodes.map((node) => {
    if (node.type !== 'Role') return node;

    const connectedNodes = getConnectedNodesForRole(node.id, nodes, edges);
    const derivedResourcesSet = new Set<string>();
    connectedNodes.forEach((containerNode) => getDerivedResourcesForNode(containerNode, nodes, derivedResourcesSet));

    const currentRules = (node.data.rules as any[]) || [{ apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] }];
    const firstRule = currentRules[0] || { apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] };
    const currentResources = (firstRule.resources as string[]) || [];

    const newResources = Array.from(derivedResourcesSet);
    const isSame = currentResources.length === newResources.length && currentResources.every((resource) => newResources.includes(resource));
    if (isSame) return node;

    hasChanges = true;
    const updatedRule = { ...firstRule, resources: newResources };
    return {
      ...node,
      data: {
        ...node.data,
        rules: [updatedRule, ...currentRules.slice(1)],
      },
    };
  });

  return hasChanges ? updatedNodes : nodes;
};
