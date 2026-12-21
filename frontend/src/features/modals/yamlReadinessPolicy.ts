/**
 * RBAC and local capacity policy diagnostics for manifest readiness.
 */

import { getLocalHardwareSpecs } from '@/features/monitoring/workerBudgetHelpers';
import { WORKLOAD_KINDS } from './yamlManifestModel';
import type { ManifestDocument } from './yamlManifestModel';

/**
 * Conservative number of pods that is safe to run on the current PC.
 * Used to flag scenario templates that a user edited beyond local capacity.
 */
export const getLocalPodCeiling = (): number => {
  const { cpuCores, memoryGb } = getLocalHardwareSpecs();
  return Math.max(10, Math.min(cpuCores * 4, Math.floor(memoryGb * 2)));
};

const buildRoleWarnings = (documents: ManifestDocument[], warnings: string[]) => {
  const roles = documents.filter((doc) => doc.kind === 'Role' || doc.kind === 'ClusterRole');
  for (const role of roles) {
    const name = role.metadata?.name || 'unnamed-role';
    const rules = role.rules || [];
    if (rules.length === 0) {
      warnings.push(
        `${role.kind || 'Role'} ${name} has no permission rules defined. Add at least one rule specifying apiGroups, resources, and verbs.`
      );
    }
  }
};

const buildBindingWarnings = (
  documents: ManifestDocument[],
  roleNames: Set<string>,
  warnings: string[]
) => {
  const bindings = documents.filter(
    (doc) => doc.kind === 'RoleBinding' || doc.kind === 'ClusterRoleBinding'
  );
  for (const binding of bindings) {
    const name = binding.metadata?.name || 'unnamed-binding';
    const subjects = binding.subjects || [];
    if (subjects.length === 0) {
      warnings.push(
        `${binding.kind || 'RoleBinding'} ${name} has no subjects assigned. Assign at least one ServiceAccount or user subject.`
      );
    }
    const roleRefName = binding.roleRef?.name;
    if (roleRefName && !roleNames.has(roleRefName)) {
      warnings.push(
        `${binding.kind || 'RoleBinding'} ${name} references role "${roleRefName}", but no matching Role or ClusterRole exists in this YAML.`
      );
    }
  }
};

export const buildRbacWarnings = (documents: ManifestDocument[], warnings: string[]) => {
  buildRoleWarnings(documents, warnings);
  const roleNames = new Set(
    documents
      .filter((doc) => doc.kind === 'Role' || doc.kind === 'ClusterRole')
      .map((doc) => doc.metadata?.name)
      .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
  );
  buildBindingWarnings(documents, roleNames, warnings);
};

export const addCapacityWarnings = (documents: ManifestDocument[], warnings: string[]) => {
  const safeCeiling = getLocalPodCeiling();
  const desiredPods = documents.reduce((total, doc) => {
    if (!WORKLOAD_KINDS.has(doc.kind || '')) return total;
    return total + (doc.kind === 'Pod' ? 1 : (doc.spec?.replicas ?? 1));
  }, 0);

  if (desiredPods > safeCeiling) {
    warnings.push(
      `This YAML asks for ${desiredPods} pods, above the safe local ceiling of about ${safeCeiling}. You likely increased replicas from the scenario template. Reduce replicas before testing on this PC.`
    );
  }

  documents.forEach((doc) => {
    const maxReplicas = doc.kind === 'HorizontalPodAutoscaler' ? doc.spec?.maxReplicas : undefined;
    if (typeof maxReplicas === 'number' && maxReplicas > safeCeiling) {
      warnings.push(
        `HPA ${doc.metadata?.name || 'unnamed-hpa'} has maxReplicas: ${maxReplicas}, which can exceed this PC's capacity (~${safeCeiling} pods). Lower maxReplicas for a local test.`
      );
    }
  });
};
