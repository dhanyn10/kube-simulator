import { Node } from '@xyflow/react';

/** Returns true when the node has an explicit namespace (data.namespace or a Namespace ancestor). */
export const hasNodeNamespace = (
  node?: Node | null,
  nodes: Node[] = [],
  nodeLookup?: ReadonlyMap<string, Node>
): boolean => {
  if (!node) return false;
  if (node.data?.namespace) return true;
  let current: Node | undefined = node;
  const seen = new Set<string>();
  let parentId = currentNodeParentId(current);
  while (parentId && !seen.has(String(parentId))) {
    const key = String(parentId);
    seen.add(key);
    const parentNode = nodeLookup
      ? nodeLookup.get(key)
      : nodes.find((candidateNode) => candidateNode.id === key);
    if (!parentNode) return false;
    if (parentNode.type === 'Namespace') return true;
    current = parentNode;
    parentId = currentNodeParentId(current);
  }
  return false;
};

const currentNodeParentId = (node: Node): string | undefined => {
  const rawParentId = node.parentId || node.data?.parentId;
  return rawParentId ? String(rawParentId) : undefined;
};

/**
 * Resolves the Kubernetes namespace for a given node, either from `node.data.namespace`
 * or by traversing parent hierarchy until reaching a Namespace container node.
 * Checks both `node.parentId` and `node.data?.parentId`.
 * Defaults to 'default' if no namespace is specified.
 */
export const resolveNodeNamespace = (
  node?: Node | null,
  nodes: Node[] = [],
  nodeLookup?: ReadonlyMap<string, Node>
): string => {
  if (!node) return 'default';
  if (node.data?.namespace) {
    return String(node.data.namespace);
  }
  let currentNode: Node | undefined = node;
  let currentParentId = currentNode.parentId || currentNode.data?.parentId;
  while (currentParentId) {
    const parentNode = nodeLookup
      ? nodeLookup.get(String(currentParentId))
      : nodes.find((candidateNode) => candidateNode.id === currentParentId);
    if (!parentNode) {
      return String(currentParentId);
    }
    if (parentNode.type === 'Namespace') {
      return String(parentNode.data?.label || parentNode.data?.name || parentNode.id);
    }
    currentNode = parentNode;
    currentParentId = currentNode.parentId || currentNode.data?.parentId;
  }
  return 'default';
};
