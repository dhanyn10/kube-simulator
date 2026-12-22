import type { Node } from '@xyflow/react';
import { sanitizeSlug } from '@/lib/utils';
import { isDuplicateResourceName } from './nodeNamingHelpers';

export { resolveTargetInfo, isDuplicateResourceName } from './nodeNamingHelpers';
export { createNodeHandlers, getInitialData } from './nodeDefaults';
export {
  sanitizeResourceLimits,
  resolveAutoImage,
  applyAutoImageLogic,
  syncWorkloadMetadata,
} from './nodeDataHelpers';

/**
 * Ensures a resource name is unique for a given resource type (Kind) within a specific Namespace.
 * Two resources with the same Kind in the same Namespace cannot share the exact same name.
 * Resources with different Kinds in the same Namespace are allowed to have the same name.
 *
 * @param desiredName Desired resource name
 * @param type K8s resource type (Kind)
 * @param parentId Namespace parent ID (or undefined)
 * @param currentNodes Current canvas nodes
 * @param excludeNodeId Optional node ID to exclude (e.g. self during rename)
 * @returns Unique resource name compliant with RFC 1123
 */
export const ensureUniqueResourceName = (
  desiredName: string,
  type: string,
  parentId: string | undefined,
  currentNodes: Node[],
  excludeNodeId?: string
): string => {
  const sanitized = sanitizeSlug(desiredName) || `${type.toLowerCase()}`;

  if (!isDuplicateResourceName(sanitized, type, parentId, currentNodes, excludeNodeId)) {
    return sanitized;
  }

  let counter = 1;
  while (counter < 1000) {
    const candidate = sanitizeSlug(`${sanitized}-${counter}`);
    if (!isDuplicateResourceName(candidate, type, parentId, currentNodes, excludeNodeId)) {
      return candidate;
    }
    counter++;
  }

  return sanitizeSlug(`${sanitized}-${Date.now().toString(36)}`);
};
