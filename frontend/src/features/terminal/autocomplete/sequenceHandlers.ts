import type { Node } from '@xyflow/react';
import type { SuggestionItem } from './types';
import { splitTokens } from '@/lib/utils';
import {
  createItem,
  NO_DEPLOYMENT_REASON,
  NO_POD_REASON,
  NO_ROLE_REASON,
  NO_ROLEBINDING_REASON,
  NO_CONFIGMAP_REASON,
  NO_SECRET_REASON,
} from './catalog';
import {
  getRoleBindingNames,
  getRoleNames,
  getConfigMapNames,
  getSecretNames,
} from './canvasNames';
import { mapResourceItems } from './candidates';

const parseScaleReplicas = (afterDep: string, depName: string): SuggestionItem[] => {
  if (afterDep.startsWith('--replicas=')) {
    const numPart = afterDep.slice('--replicas='.length);
    return ['1', '2', '3', '5', '10']
      .filter(n => n.startsWith(numPart))
      .map(n => createItem(`kubectl scale deployment/${depName} --replicas=${n}`, n, 'Subcommand', `Set replica count to ${n}`));
  }

  if (!afterDep || '--replicas='.startsWith(afterDep)) {
    return [createItem(`kubectl scale deployment/${depName} --replicas=`, '--replicas=', 'Subcommand', 'Specify replica count')];
  }
  return [];
};

const parseScaleWithDeployment = (restTrim: string, rest: string, deployNames: string[]): SuggestionItem[] => {
  if (!restTrim.startsWith('deployment/')) return [];

  const depPart = restTrim.slice('deployment/'.length);
  const spaceIdx = depPart.indexOf(' ');

  if (spaceIdx !== -1 || rest.endsWith(' ')) {
    const depName = spaceIdx !== -1 ? depPart.slice(0, spaceIdx) : depPart;
    const afterDep = spaceIdx !== -1 ? depPart.slice(spaceIdx + 1).trim() : '';
    return parseScaleReplicas(afterDep, depName);
  }

  const matched = deployNames.filter(n => n.toLowerCase().startsWith(depPart));
  return mapResourceItems(matched, n => `kubectl scale deployment/${n} `, n => `deployment/${n}`, 'Deployment', n => `Deployment ${n}`);
};

const handleScaleSequence = (input: string, deployNames: string[]): SuggestionItem[] => {
  if (deployNames.length === 0) {
    return [createItem('kubectl scale deployment/', 'kubectl scale deployment/', 'Subcommand', 'Scale a deployment resource', true, NO_DEPLOYMENT_REASON)];
  }

  const rest = input.slice('kubectl scale'.length);
  const restTrim = rest.trim();

  if (!restTrim) {
    return mapResourceItems(deployNames, n => `kubectl scale deployment/${n} `, n => `deployment/${n}`, 'Deployment', n => `Deployment ${n}`);
  }

  return parseScaleWithDeployment(restTrim, rest, deployNames);
};

const handleSetImageSequence = (input: string, deployNames: string[]): SuggestionItem[] => {
  if (deployNames.length === 0) {
    return [createItem('kubectl set image deployment/', 'kubectl set image deployment/', 'Subcommand', 'Update deployment container image', true, NO_DEPLOYMENT_REASON)];
  }
  if (input === 'kubectl set' || input.startsWith('kubectl set ')) {
    let rest = input.slice('kubectl set'.length).trimStart();
    if (rest.startsWith('image')) {
      rest = rest.slice('image'.length).trimStart();
    }
    if (rest.startsWith('deployment/')) {
      rest = rest.slice('deployment/'.length).trimStart();
    }

    if (!rest.includes(' ')) {
      const matched = deployNames.filter(n => n.toLowerCase().startsWith(rest));
      return mapResourceItems(matched, n => `kubectl set image deployment/${n} `, n => `deployment/${n}`, 'Deployment', n => `Deployment ${n}`);
    }
    const [depName] = splitTokens(rest);
    return [createItem(`kubectl set image deployment/${depName} app-container=nginx:1.25`, 'app-container=nginx:1.25', 'Subcommand', 'Set container image version')];
  }
  return [];
};

const handleRolloutSequence = (input: string, deployNames: string[]): SuggestionItem[] => {
  if (deployNames.length === 0) {
    return [createItem('kubectl rollout status deploy/', 'kubectl rollout status deploy/', 'Subcommand', 'Show rollout status', true, NO_DEPLOYMENT_REASON)];
  }
  if (input === 'kubectl rollout' || input === 'kubectl rollout ') {
    const items: SuggestionItem[] = [];
    deployNames.forEach(n => {
      items.push(
        createItem(`kubectl rollout status deploy/${n}`, `status deploy/${n}`, 'Subcommand', 'Show rollout status'),
        createItem(`kubectl rollout history deploy/${n}`, `history deploy/${n}`, 'Subcommand', 'Show rollout history'),
        createItem(`kubectl rollout undo deploy/${n}`, `undo deploy/${n}`, 'Subcommand', 'Undo previous rollout')
      );
    });
    return items;
  }
  if (input.startsWith('kubectl rollout ')) {
    const rest = input.slice('kubectl rollout '.length).trim();
    for (const action of ['status', 'history', 'undo']) {
      const prefix = `${action} deploy/`;
      if (rest.startsWith(prefix)) {
        const depPart = rest.slice(prefix.length);
        const matched = deployNames.filter(n => n.toLowerCase().startsWith(depPart));
        return mapResourceItems(matched, n => `kubectl rollout ${action} deploy/${n}`, n => `deploy/${n}`, 'Deployment', n => `Deployment ${n}`);
      }
    }
  }
  return [];
};

const handleDescribePrefix = (
  prefix: string,
  input: string,
  resourceNames: string[],
  noReason: string,
  category: SuggestionItem['category'] = 'Command'
): SuggestionItem[] => {
  if (resourceNames.length === 0) {
    return [createItem(prefix, prefix.trim(), category, `Describe ${prefix.trim()} specs`, true, noReason)];
  }
  const rest = input.slice(prefix.length).trim();
  const matched = resourceNames.filter(n => n.toLowerCase().startsWith(rest));
  return mapResourceItems(matched, n => `${prefix}${n}`, n => n, category, n => `Describe ${n}`);
};

const DESCRIBE_CONFIGS: Array<{
  prefix: string;
  getNames: (nodes: Node[], deployNames: string[], podNames: string[]) => string[];
  noReason: string;
  category?: SuggestionItem['category'];
}> = [
  { prefix: 'kubectl describe rolebinding ', getNames: (nodes) => getRoleBindingNames(nodes), noReason: NO_ROLEBINDING_REASON },
  { prefix: 'kubectl describe role ', getNames: (nodes) => getRoleNames(nodes), noReason: NO_ROLE_REASON },
  { prefix: 'kubectl describe cm ', getNames: (nodes) => getConfigMapNames(nodes), noReason: NO_CONFIGMAP_REASON },
  { prefix: 'kubectl describe configmap ', getNames: (nodes) => getConfigMapNames(nodes), noReason: NO_CONFIGMAP_REASON },
  { prefix: 'kubectl describe secret ', getNames: (nodes) => getSecretNames(nodes), noReason: NO_SECRET_REASON },
  { prefix: 'kubectl describe deploy ', getNames: (_, deployNames) => deployNames, noReason: NO_DEPLOYMENT_REASON, category: 'Deployment' },
  { prefix: 'kubectl describe pod ', getNames: (_, __, podNames) => podNames, noReason: NO_POD_REASON, category: 'Pod' },
];

const handleDescribeSequence = (
  input: string,
  deployNames: string[],
  podNames: string[],
  nodes: Node[] = []
): SuggestionItem[] => {
  const rbNames = getRoleBindingNames(nodes);
  const rNames = getRoleNames(nodes);
  const cmNames = getConfigMapNames(nodes);
  const secNames = getSecretNames(nodes);

  if (input === 'kubectl describe' || input === 'kubectl describe ') {
    return [
      createItem('kubectl describe deploy ', 'deploy', 'Subcommand', 'Describe deployment specs', deployNames.length === 0, deployNames.length === 0 ? NO_DEPLOYMENT_REASON : undefined),
      createItem('kubectl describe pod ', 'pod', 'Subcommand', 'Describe pod specs & events', podNames.length === 0, podNames.length === 0 ? NO_POD_REASON : undefined),
      createItem('kubectl describe role ', 'role', 'Subcommand', 'Describe role specs & rules', rNames.length === 0, rNames.length === 0 ? NO_ROLE_REASON : undefined),
      createItem('kubectl describe rolebinding ', 'rolebinding', 'Subcommand', 'Describe rolebinding specs & subjects', rbNames.length === 0, rbNames.length === 0 ? NO_ROLEBINDING_REASON : undefined),
      createItem('kubectl describe cm ', 'cm', 'Subcommand', 'Describe configmap data', cmNames.length === 0, cmNames.length === 0 ? NO_CONFIGMAP_REASON : undefined),
      createItem('kubectl describe secret ', 'secret', 'Subcommand', 'Describe secret data', secNames.length === 0, secNames.length === 0 ? NO_SECRET_REASON : undefined)
    ];
  }

  const matchedConfig = DESCRIBE_CONFIGS.find(cfg => input.startsWith(cfg.prefix));
  if (matchedConfig) {
    const names = matchedConfig.getNames(nodes, deployNames, podNames);
    return handleDescribePrefix(matchedConfig.prefix, input, names, matchedConfig.noReason, matchedConfig.category);
  }

  return [];
};

const handleDeleteSequence = (input: string, deployNames: string[], podNames: string[]): SuggestionItem[] => {
  const hasDeploys = deployNames.length > 0;
  const hasPods = podNames.length > 0;

  if (input === 'kubectl delete' || input === 'kubectl delete ') {
    return [
      createItem('kubectl delete pod ', 'pod', 'Subcommand', 'Delete pod', !hasPods, !hasPods ? NO_POD_REASON : undefined),
      createItem('kubectl delete deployment ', 'deployment', 'Subcommand', 'Delete deployment', !hasDeploys, !hasDeploys ? NO_DEPLOYMENT_REASON : undefined),
      createItem('kubectl delete service ', 'service', 'Subcommand', 'Delete service'),
    ];
  }

  if (input.startsWith('kubectl delete pod ')) {
    if (!hasPods) return [createItem('kubectl delete pod ', 'pod', 'Pod', 'Delete pod', true, NO_POD_REASON)];
    const rest = input.slice('kubectl delete pod '.length).trim();
    const matched = podNames.filter(n => n.toLowerCase().startsWith(rest));
    return mapResourceItems(matched, n => `kubectl delete pod ${n}`, n => n, 'Pod', n => `Delete pod ${n}`);
  }

  return [];
};

const handleLogsSequence = (input: string, podNames: string[]): SuggestionItem[] => {
  if (podNames.length === 0) {
    return [createItem('kubectl logs ', 'logs', 'Pod', 'Stream container logs', true, NO_POD_REASON)];
  }
  const rest = input.slice('kubectl logs'.length).trim();
  const matched = podNames.filter(n => n.toLowerCase().startsWith(rest));
  return mapResourceItems(matched, n => `kubectl logs ${n}`, n => n, 'Pod', n => `Stream logs for ${n}`);
};

export const matchSequenceCandidates = (
  norm: string,
  deployNames: string[],
  podNames: string[],
  nodes: Node[]
): SuggestionItem[] | null => {
  if (norm.startsWith('kubectl scale')) return handleScaleSequence(norm, deployNames);
  if (norm.startsWith('kubectl set')) return handleSetImageSequence(norm, deployNames);
  if (norm.startsWith('kubectl rollout')) return handleRolloutSequence(norm, deployNames);
  if (norm.startsWith('kubectl describe')) return handleDescribeSequence(norm, deployNames, podNames, nodes);
  if (norm.startsWith('kubectl delete')) return handleDeleteSequence(norm, deployNames, podNames);
  if (norm.startsWith('kubectl logs')) return handleLogsSequence(norm, podNames);
  return null;
};
