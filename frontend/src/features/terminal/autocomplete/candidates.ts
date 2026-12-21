import type { Node } from '@xyflow/react';
import type { SuggestionItem } from './types';
import {
  createItem,
  CONFIG_SUBCOMMANDS,
  GET_SUBCOMMANDS,
  KUBECTL_TOP_COMMANDS,
  NO_DEPLOYMENT_REASON,
  NO_POD_REASON,
  NO_ROLE_REASON,
  NO_ROLEBINDING_REASON,
  NO_CONFIGMAP_REASON,
  NO_SECRET_REASON,
} from './catalog';
import {
  getDeploymentNames,
  getPodNames,
  getRoleBindingNames,
  getRoleNames,
  getConfigMapNames,
  getSecretNames,
} from './canvasNames';

export const mapResourceItems = (
  names: string[],
  valuePattern: (n: string) => string,
  labelPattern: (n: string) => string,
  cat: SuggestionItem['category'],
  descPattern: (n: string) => string
): SuggestionItem[] => {
  return names.map(n => createItem(valuePattern(n), labelPattern(n), cat, descPattern(n)));
};

const getRolloutCandidates = (sub: string, deployNames: string[]): SuggestionItem[] => {
  if (!('rollout'.startsWith(sub))) return [];
  if (deployNames.length === 0) {
    return [createItem('kubectl rollout status deploy/', 'kubectl rollout status deploy/', 'Command', 'Check rolling update progress', true, NO_DEPLOYMENT_REASON)];
  }
  const items: SuggestionItem[] = [];
  deployNames.forEach(n => {
    items.push(
      createItem(`kubectl rollout status deploy/${n}`, `kubectl rollout status deploy/${n}`, 'Command', 'Check rolling update progress'),
      createItem(`kubectl rollout history deploy/${n}`, `kubectl rollout history deploy/${n}`, 'Command', 'View revision history'),
      createItem(`kubectl rollout undo deploy/${n}`, `kubectl rollout undo deploy/${n}`, 'Command', 'Rollback to previous revision')
    );
  });
  return items;
};

const getLogsCandidates = (sub: string, hasPods: boolean, podNames: string[]): SuggestionItem[] => {
  if (!('logs'.startsWith(sub))) return [];
  return [{
    ...createItem('kubectl logs ', 'kubectl logs <pod-name>', 'Subcommand', 'Stream container logs', !hasPods, !hasPods ? NO_POD_REASON : undefined),
    subItems: podNames,
  }];
};

const getDescribeCandidates = (sub: string, deployNames: string[], podNames: string[], nodes: Node[]): SuggestionItem[] => {
  if (!('describe'.startsWith(sub))) return [];
  const hasDeploys = deployNames.length > 0;
  const hasPods = podNames.length > 0;
  const hasRbs = getRoleBindingNames(nodes).length > 0;
  const hasRoles = getRoleNames(nodes).length > 0;
  const hasCms = getConfigMapNames(nodes).length > 0;
  const hasSecrets = getSecretNames(nodes).length > 0;

  return [
    createItem('kubectl describe deploy ', 'kubectl describe deploy', 'Subcommand', 'Describe deployment specs', !hasDeploys, !hasDeploys ? NO_DEPLOYMENT_REASON : undefined),
    createItem('kubectl describe pod ', 'kubectl describe pod', 'Subcommand', 'Describe pod specs & events', !hasPods, !hasPods ? NO_POD_REASON : undefined),
    createItem('kubectl describe role ', 'kubectl describe role', 'Subcommand', 'Describe role specs & rules', !hasRoles, !hasRoles ? NO_ROLE_REASON : undefined),
    createItem('kubectl describe rolebinding ', 'kubectl describe rolebinding', 'Subcommand', 'Describe rolebinding specs & subjects', !hasRbs, !hasRbs ? NO_ROLEBINDING_REASON : undefined),
    createItem('kubectl describe cm ', 'kubectl describe cm', 'Subcommand', 'Describe configmap data', !hasCms, !hasCms ? NO_CONFIGMAP_REASON : undefined),
    createItem('kubectl describe secret ', 'kubectl describe secret', 'Subcommand', 'Describe secret data', !hasSecrets, !hasSecrets ? NO_SECRET_REASON : undefined)
  ];
};

const getScaleCandidates = (sub: string, deployNames: string[]): SuggestionItem[] => {
  if (!('scale'.startsWith(sub))) return [];
  if (deployNames.length === 0) {
    return [createItem('kubectl scale deployment/', 'kubectl scale deployment/', 'Subcommand', 'Scale deployment replicas', true, NO_DEPLOYMENT_REASON)];
  }
  return mapResourceItems(
    deployNames,
    n => `kubectl scale deployment/${n} --replicas=3`,
    n => `kubectl scale deployment/${n} --replicas=3`,
    'Subcommand',
    n => `Scale deployment ${n}`
  );
};

const getSetCandidates = (sub: string, deployNames: string[]): SuggestionItem[] => {
  if (!('set'.startsWith(sub))) return [];
  if (deployNames.length === 0) {
    return [createItem('kubectl set image deployment/', 'kubectl set image deployment/', 'Subcommand', 'Set container image', true, NO_DEPLOYMENT_REASON)];
  }
  return mapResourceItems(
    deployNames,
    n => `kubectl set image deployment/${n} app-container=nginx:1.25`,
    n => `kubectl set image deployment/${n} app-container=nginx:1.25`,
    'Subcommand',
    n => `Set image for ${n}`
  );
};

const getDeleteCandidates = (sub: string, hasPods: boolean): SuggestionItem[] => {
  if (!('delete'.startsWith(sub))) return [];
  return [createItem('kubectl delete pod ', 'kubectl delete pod', 'Subcommand', 'Delete pod', !hasPods, !hasPods ? NO_POD_REASON : undefined)];
};

/**
 * Builds subcommand suggestions for the second token of a `kubectl` command.
 * Each candidate group is gated on the partially typed token, so only matching
 * families (get, config, rollout, logs, describe, scale, set, delete) contribute.
 * Resource-dependent groups (rollout, logs, describe, scale, set, delete) are
 * marked disabled with an explanatory reason when the canvas has no matching
 * resource (deployment, pod, role, configmap or secret).
 *
 * @param sub - Partially typed subcommand token (e.g. `"ro"` for rollout).
 * @param nodes - Active canvas nodes used to resolve dynamic resource names.
 * @returns Flat list of suggestion items for the current subcommand token.
 */
export const getKubectlSubcommandCandidates = (sub: string, nodes: Node[] = []): SuggestionItem[] => {
  const list: SuggestionItem[] = [];
  const deployNames = getDeploymentNames(nodes);
  const podNames = getPodNames(nodes);

  if ('get'.startsWith(sub)) list.push(...GET_SUBCOMMANDS);
  if ('config'.startsWith(sub)) list.push(...CONFIG_SUBCOMMANDS);

  list.push(
    ...getRolloutCandidates(sub, deployNames),
    ...getLogsCandidates(sub, podNames.length > 0, podNames),
    ...getDescribeCandidates(sub, deployNames, podNames, nodes),
    ...getScaleCandidates(sub, deployNames),
    ...getSetCandidates(sub, deployNames),
    ...getDeleteCandidates(sub, podNames.length > 0)
  );

  return list;
};

export const getTopLevelKubectlCommands = (deployNames: string[], podNames: string[]): SuggestionItem[] => {
  return KUBECTL_TOP_COMMANDS.map(c => {
    if (['kubectl scale', 'kubectl set image', 'kubectl rollout'].includes(c.value)) {
      return { ...c, disabled: deployNames.length === 0, disabledReason: deployNames.length === 0 ? NO_DEPLOYMENT_REASON : undefined };
    }
    if (c.value === 'kubectl logs') {
      return { ...c, disabled: podNames.length === 0, disabledReason: podNames.length === 0 ? NO_POD_REASON : undefined };
    }
    return c;
  });
};
