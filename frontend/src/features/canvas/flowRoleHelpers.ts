import type { Edge, Node } from '@xyflow/react';

export const NODE_TYPE_TO_RESOURCE: Record<string, string> = {
  Pod: 'pods',
  Service: 'services',
  PVC: 'persistentvolumeclaims',
  ConfigMap: 'configmaps',
  Secret: 'secrets',
  ReplicaSet: 'replicasets',
  StatefulSet: 'statefulsets',
};

export const getDerivedResourcesForNode = (cn: Node, nodes: Node[], derivedResourcesSet: Set<string>) => {
  if (cn.type === 'Deployment' || cn.type === 'StatefulSet') {
    derivedResourcesSet.add(cn.type === 'StatefulSet' ? 'statefulsets' : 'deployments');
    const childPods = nodes.filter((p) => p.parentId === cn.id);
    if (childPods.length > 0 || ((cn.data?.replicas as number) || 0) > 0) {
      derivedResourcesSet.add('pods');
    }
    return;
  }
  const resourceName = cn.type ? NODE_TYPE_TO_RESOURCE[cn.type] : undefined;
  if (resourceName) {
    derivedResourcesSet.add(resourceName);
  }
};

export const getConnectedNodesForRole = (roleNodeId: string, nodes: Node[], edges: Edge[]): Node[] => {
  const connectedNodeIds = new Set<string>();
  edges.forEach((e) => {
    if (e.source === roleNodeId) connectedNodeIds.add(e.target);
    else if (e.target === roleNodeId) connectedNodeIds.add(e.source);
  });
  return nodes.filter((n) => connectedNodeIds.has(n.id));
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
  const roleNodes = nodes.filter((n) => n.type === 'Role');
  if (roleNodes.length === 0) return nodes;

  let hasChanges = false;
  const updatedNodes = nodes.map((node) => {
    if (node.type !== 'Role') return node;

    const connectedNodes = getConnectedNodesForRole(node.id, nodes, edges);
    const derivedResourcesSet = new Set<string>();
    connectedNodes.forEach((cn) => getDerivedResourcesForNode(cn, nodes, derivedResourcesSet));

    const currentRules = (node.data.rules as any[]) || [{ apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] }];
    const firstRule = currentRules[0] || { apiGroups: [''], resources: [], verbs: ['get', 'list', 'watch'] };
    const currentResources = (firstRule.resources as string[]) || [];

    const newResources = Array.from(derivedResourcesSet);
    const isSame = currentResources.length === newResources.length && newResources.every((r) => currentResources.includes(r));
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
