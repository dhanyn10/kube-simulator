import { APP_VERSION, getNextMinorVersion } from '@/constants/config';
import type { SuggestionItem } from './types';

const NEXT_MINOR_VERSION = getNextMinorVersion(APP_VERSION);

export const NO_DEPLOYMENT_REASON = '(no Deployment on canvas)';
export const NO_POD_REASON = '(no Pod on canvas)';
export const NO_ROLE_REASON = '(no Role on canvas)';
export const NO_ROLEBINDING_REASON = '(no RoleBinding on canvas)';
export const NO_CONFIGMAP_REASON = '(no ConfigMap on canvas)';
export const NO_SECRET_REASON = '(no Secret on canvas)';

export const createItem = (
  value: string,
  label: string,
  category: SuggestionItem['category'],
  description: string,
  disabled = false,
  disabledReason?: string
): SuggestionItem => ({
  value,
  label,
  category,
  description,
  disabled,
  disabledReason,
});

const createSuggestionMap = (
  tuples: [string, string, SuggestionItem['category'], string][]
): SuggestionItem[] => {
  return tuples.map(([value, label, category, description]) =>
    createItem(value, label, category, description)
  );
};

export const ADMIN_SUGGESTIONS: SuggestionItem[] = createSuggestionMap([
  [`try version update ${NEXT_MINOR_VERSION}`, 'try version update <version>', 'Admin', 'Simulate update notification badge button'],
  [`try version current ${APP_VERSION}`, 'try version current <version>', 'Admin', 'Simulate current application version'],
  ['try version clear', 'try version clear', 'Admin', 'Clear simulated current version'],
  ['try clear', 'try clear', 'Admin', 'Clear all simulated version settings'],
  ['try status', 'try status', 'Admin', 'View secret mode status'],
  ['logout', 'logout', 'Admin', 'Exit Admin Mode and return to standard CLI'],
]);

export const KUBECTL_TOP_COMMANDS: SuggestionItem[] = createSuggestionMap([
  ['kubectl get', 'kubectl get', 'Subcommand', 'Display one or many resources'],
  ['kubectl config', 'kubectl config', 'Subcommand', 'Modify kubeconfig files and user contexts'],
  ['kubectl logs', 'kubectl logs', 'Subcommand', 'Print the logs for a container in a pod'],
  ['kubectl exec', 'kubectl exec', 'Subcommand', 'Execute a command in a container (e.g. env)'],
  ['kubectl describe', 'kubectl describe', 'Subcommand', 'Show details of a specific resource'],
  ['kubectl scale', 'kubectl scale', 'Subcommand', 'Set a new size for a Deployment'],
  ['kubectl set image', 'kubectl set image', 'Subcommand', 'Update image of a Deployment'],
  ['kubectl rollout', 'kubectl rollout', 'Subcommand', 'Manage the rollout of a resource'],
  ['kubectl delete', 'kubectl delete', 'Subcommand', 'Delete resources by resource and name'],
]);

export const CONFIG_SUBCOMMANDS: SuggestionItem[] = createSuggestionMap([
  ['kubectl config get-contexts', 'kubectl config get-contexts', 'Command', 'List all available user contexts'],
  ['kubectl config current-context', 'kubectl config current-context', 'Command', 'Display the current user context'],
  ['kubectl config view', 'kubectl config view', 'Command', 'Display merged kubeconfig settings'],
  ['kubectl config use-context ', 'kubectl config use-context <user>', 'Command', 'Set the current-context in kubeconfig'],
]);

export const GET_SUBCOMMANDS: SuggestionItem[] = createSuggestionMap([
  ['kubectl get pods', 'kubectl get pods', 'Command', 'List all pods on canvas'],
  ['kubectl get deployments', 'kubectl get deployments', 'Command', 'List deployments on canvas'],
  ['kubectl get services', 'kubectl get services', 'Command', 'List services on canvas'],
  ['kubectl get namespaces', 'kubectl get namespaces', 'Command', 'List namespaces on canvas'],
  ['kubectl get statefulsets', 'kubectl get statefulsets', 'Command', 'List statefulsets on canvas'],
  ['kubectl get roles', 'kubectl get roles', 'Command', 'List roles on canvas'],
  ['kubectl get rolebindings', 'kubectl get rolebindings', 'Command', 'List rolebindings on canvas'],
  ['kubectl get configmaps', 'kubectl get configmaps', 'Command', 'List configmaps on canvas'],
  ['kubectl get secrets', 'kubectl get secrets', 'Command', 'List secrets on canvas'],
  ['kubectl get pvcs', 'kubectl get pvcs', 'Command', 'List persistentvolumeclaims on canvas'],
  ['kubectl get all', 'kubectl get all', 'Command', 'List all resources on canvas'],
]);

export const UTILITY_COMMANDS: SuggestionItem[] = createSuggestionMap([
  ['history', 'history', 'Utility', 'View command execution history'],
  ['help', 'help', 'Utility', 'Show help and available commands'],
  ['clear', 'clear', 'Utility', 'Clear terminal output'],
]);
