/**
 * Service selector and StatefulSet governing-service helpers.
 */

import { resolveManifestName, sanitizeName } from './sharedPrimitives';

/** Checks whether a Service selector references the given workload node. */
const isMatchingServiceSelector = (svc: any, node: any): boolean => {
  const sel = svc?.data?.selector;
  if (!sel) return false;
  const nodeLabel = node.data?.label;
  return (
    sel === node.id ||
    sel === nodeLabel ||
    sel === node.data?.baseName ||
    sanitizeName(sel) === sanitizeName(nodeLabel) ||
    sanitizeName(sel) === resolveManifestName(node)
  );
};

/** Finds Services connected to or selecting a StatefulSet. */
const findCandidateServicesForStatefulSet = (
  node: any,
  _name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] => {
  const candidates: any[] = [];
  const seen = new Set<string>();

  const addCandidate = (candidate: any) => {
    if (candidate?.type === 'Service' && !seen.has(candidate.id)) {
      seen.add(candidate.id);
      candidates.push(candidate);
    }
  };

  for (const edge of targetEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(edge.source));
  }
  for (const edge of sourceEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(edge.target));
  }
  for (const nodeCandidate of nodeMap.values()) {
    if (nodeCandidate?.type === 'Service' && isMatchingServiceSelector(nodeCandidate, node)) {
      addCandidate(nodeCandidate);
    }
  }
  return candidates;
};

/** Resolves the governing Service name for a StatefulSet. */
export const resolveStatefulSetServiceName = (
  node: any,
  name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): string => {
  if (node.data?.serviceName) {
    return sanitizeName(node.data.serviceName) || name;
  }
  const candidates = findCandidateServicesForStatefulSet(node, name, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (candidates.length === 0) {
    return name;
  }
  const headlessSvc = candidates.find((s) => s.data?.serviceType === 'Headless');
  const chosen = headlessSvc || candidates[0];
  return (
    sanitizeName(chosen.data?.label) ||
    sanitizeName(chosen.data?.baseName) ||
    sanitizeName(chosen.data?.name) ||
    sanitizeName(chosen.id) ||
    name
  );
};
