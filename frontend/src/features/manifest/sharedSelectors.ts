/**
 * Service selector and StatefulSet governing-service helpers.
 */

import { sanitizeName } from './sharedPrimitives';

/** Checks whether a Service selector references the given workload node. */
export const isMatchingServiceSelector = (svc: any, node: any): boolean => {
  const sel = svc?.data?.selector;
  if (!sel) return false;
  const nodeLabel = node.data?.label;
  return (
    sel === node.id ||
    sel === nodeLabel ||
    sel === node.data?.baseName ||
    sanitizeName(sel) === sanitizeName(nodeLabel)
  );
};

/** Finds Services connected to or selecting a StatefulSet. */
export const findCandidateServicesForStatefulSet = (
  node: any,
  _name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] => {
  const candidates: any[] = [];
  const seen = new Set<string>();

  const addCandidate = (s: any) => {
    if (s?.type === 'Service' && !seen.has(s.id)) {
      seen.add(s.id);
      candidates.push(s);
    }
  };

  for (const e of targetEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(e.source));
  }
  for (const e of sourceEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(e.target));
  }
  for (const n of nodeMap.values()) {
    if (n?.type === 'Service' && isMatchingServiceSelector(n, node)) {
      addCandidate(n);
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
    return sanitizeName(node.data.serviceName);
  }
  const candidates = findCandidateServicesForStatefulSet(node, name, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (candidates.length === 0) {
    return name;
  }
  const headlessSvc = candidates.find((s) => s.data?.serviceType === 'Headless');
  const chosen = headlessSvc || candidates[0];
  return sanitizeName(chosen.data?.label || chosen.id || name);
};
