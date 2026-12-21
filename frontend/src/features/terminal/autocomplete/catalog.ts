import { APP_VERSION, getNextMinorVersion } from '@/constants/config';
import type { CommandSpecNode, SuggestionItem } from './types';
import {
  getDeploymentNames,
  getPodNames,
  getRoleNames,
  getRoleBindingNames,
  getConfigMapNames,
  getSecretNames,
} from './canvasNames';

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

export const COMMAND_SPEC_TREE: CommandSpecNode[] = [
  {
    name: 'kubectl',
    category: 'Subcommand',
    description: 'Kubernetes CLI Tool',
    children: [
      {
        name: 'get',
        category: 'Subcommand',
        description: 'Display one or many resources',
        children: [
          { name: 'pods', category: 'Command', description: 'List all pods on canvas' },
          { name: 'deployments', category: 'Command', description: 'List deployments on canvas' },
          { name: 'services', category: 'Command', description: 'List services on canvas' },
          { name: 'namespaces', category: 'Command', description: 'List namespaces on canvas' },
          { name: 'statefulsets', category: 'Command', description: 'List statefulsets on canvas' },
          { name: 'roles', category: 'Command', description: 'List roles on canvas' },
          { name: 'rolebindings', category: 'Command', description: 'List rolebindings on canvas' },
          { name: 'configmaps', category: 'Command', description: 'List configmaps on canvas' },
          { name: 'secrets', category: 'Command', description: 'List secrets on canvas' },
          { name: 'pvcs', category: 'Command', description: 'List persistentvolumeclaims on canvas' },
          { name: 'all', category: 'Command', description: 'List all resources on canvas' },
        ],
      },
      {
        name: 'config',
        category: 'Subcommand',
        description: 'Modify kubeconfig files and user contexts',
        children: [
          { name: 'get-contexts', category: 'Command', description: 'List all available user contexts' },
          { name: 'current-context', category: 'Command', description: 'Display the current user context' },
          { name: 'view', category: 'Command', description: 'Display merged kubeconfig settings' },
          { name: 'use-context ', category: 'Command', description: 'Set the current-context in kubeconfig' },
        ],
      },
      {
        name: 'logs ',
        category: 'Subcommand',
        description: 'Print the logs for a container in a pod',
        requiresResourceReason: (nodes) => getPodNames(nodes).length === 0 ? NO_POD_REASON : null,
        subItemsResolver: (nodes) => getPodNames(nodes),
      },
      {
        name: 'exec ',
        category: 'Subcommand',
        description: 'Execute command in container (e.g. env)',
        requiresResourceReason: (nodes) => getPodNames(nodes).length === 0 ? NO_POD_REASON : null,
        dynamicChildren: (nodes) => getPodNames(nodes).map(n => ({
          name: `${n} -- env`,
          category: 'Pod',
          description: `Print environment variables for ${n}`,
        })),
      },
      {
        name: 'describe',
        category: 'Subcommand',
        description: 'Show details of a specific resource',
        children: [
          {
            name: 'deploy ',
            category: 'Subcommand',
            description: 'Describe deployment specs',
            requiresResourceReason: (nodes) => getDeploymentNames(nodes).length === 0 ? NO_DEPLOYMENT_REASON : null,
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({ name: n, category: 'Deployment', description: `Describe ${n}` })),
          },
          {
            name: 'pod ',
            category: 'Subcommand',
            description: 'Describe pod specs & events',
            requiresResourceReason: (nodes) => getPodNames(nodes).length === 0 ? NO_POD_REASON : null,
            dynamicChildren: (nodes) => getPodNames(nodes).map(n => ({ name: n, category: 'Pod', description: `Describe ${n}` })),
          },
          {
            name: 'role ',
            category: 'Subcommand',
            description: 'Describe role specs & rules',
            requiresResourceReason: (nodes) => getRoleNames(nodes).length === 0 ? NO_ROLE_REASON : null,
            dynamicChildren: (nodes) => getRoleNames(nodes).map(n => ({ name: n, category: 'Command', description: `Describe ${n}` })),
          },
          {
            name: 'rolebinding ',
            category: 'Subcommand',
            description: 'Describe rolebinding specs & subjects',
            requiresResourceReason: (nodes) => getRoleBindingNames(nodes).length === 0 ? NO_ROLEBINDING_REASON : null,
            dynamicChildren: (nodes) => getRoleBindingNames(nodes).map(n => ({ name: n, category: 'Command', description: `Describe ${n}` })),
          },
          {
            name: 'cm ',
            category: 'Subcommand',
            description: 'Describe configmap data',
            requiresResourceReason: (nodes) => getConfigMapNames(nodes).length === 0 ? NO_CONFIGMAP_REASON : null,
            dynamicChildren: (nodes) => getConfigMapNames(nodes).map(n => ({ name: n, category: 'Command', description: `Describe ${n}` })),
          },
          {
            name: 'secret ',
            category: 'Subcommand',
            description: 'Describe secret data',
            requiresResourceReason: (nodes) => getSecretNames(nodes).length === 0 ? NO_SECRET_REASON : null,
            dynamicChildren: (nodes) => getSecretNames(nodes).map(n => ({ name: n, category: 'Command', description: `Describe ${n}` })),
          },
          { name: 'service <name>', category: 'Subcommand', description: 'Describe service type & port' },
          { name: 'namespace <name>', category: 'Subcommand', description: 'Describe namespace status' },
          { name: 'ingress <name>', category: 'Subcommand', description: 'Describe ingress host & backend' },
          { name: 'pvc <name>', category: 'Subcommand', description: 'Describe PVC storage details' },
          { name: 'hpa <name>', category: 'Subcommand', description: 'Describe HPA min/max/CPU target' },
        ],
      },
      {
        name: 'scale',
        category: 'Subcommand',
        description: 'Set a new size for a Deployment',
        requiresResourceReason: (nodes) => getDeploymentNames(nodes).length === 0 ? NO_DEPLOYMENT_REASON : null,
        children: [
          {
            name: 'deployment/',
            category: 'Subcommand',
            description: 'Scale deployment replicas',
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({
              name: `${n} --replicas=3`,
              category: 'Deployment',
              description: `Scale deployment ${n}`,
            })),
          },
        ],
      },
      {
        name: 'set',
        category: 'Subcommand',
        description: 'Update image of a Deployment',
        requiresResourceReason: (nodes) => getDeploymentNames(nodes).length === 0 ? NO_DEPLOYMENT_REASON : null,
        children: [
          {
            name: 'image deployment/',
            category: 'Subcommand',
            description: 'Set container image',
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({
              name: `${n} app-container=nginx:1.25`,
              category: 'Deployment',
              description: `Set image for ${n}`,
            })),
          },
        ],
      },
      {
        name: 'rollout',
        category: 'Subcommand',
        description: 'Manage the rollout of a resource',
        requiresResourceReason: (nodes) => getDeploymentNames(nodes).length === 0 ? NO_DEPLOYMENT_REASON : null,
        children: [
          {
            name: 'status deploy/',
            category: 'Subcommand',
            description: 'Check rolling update progress',
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({ name: n, category: 'Deployment', description: `Check rollout status for ${n}` })),
          },
          {
            name: 'history deploy/',
            category: 'Subcommand',
            description: 'View revision history',
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({ name: n, category: 'Deployment', description: `View revision history for ${n}` })),
          },
          {
            name: 'undo deploy/',
            category: 'Subcommand',
            description: 'Rollback to previous revision',
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({ name: n, category: 'Deployment', description: `Undo rollout for ${n}` })),
          },
        ],
      },
      {
        name: 'delete',
        category: 'Subcommand',
        description: 'Delete resources by resource and name',
        children: [
          {
            name: 'pod ',
            category: 'Subcommand',
            description: 'Delete pod',
            requiresResourceReason: (nodes) => getPodNames(nodes).length === 0 ? NO_POD_REASON : null,
            dynamicChildren: (nodes) => getPodNames(nodes).map(n => ({ name: n, category: 'Pod', description: `Delete pod ${n}` })),
          },
          {
            name: 'deployment ',
            category: 'Subcommand',
            description: 'Delete deployment',
            requiresResourceReason: (nodes) => getDeploymentNames(nodes).length === 0 ? NO_DEPLOYMENT_REASON : null,
            dynamicChildren: (nodes) => getDeploymentNames(nodes).map(n => ({ name: n, category: 'Deployment', description: `Delete deployment ${n}` })),
          },
          {
            name: 'service ',
            category: 'Subcommand',
            description: 'Delete service',
          },
        ],
      },
    ],
  },
  { name: 'history', category: 'Utility', description: 'View command execution history' },
  { name: 'help', category: 'Utility', description: 'Show help and available commands' },
  { name: 'clear', category: 'Utility', description: 'Clear terminal output' },
];

export const ADMIN_SPEC_TREE: CommandSpecNode[] = [
  {
    name: 'try',
    category: 'Admin',
    description: 'Admin Simulation Commands',
    children: [
      {
        name: 'version',
        category: 'Admin',
        description: 'Simulate application versions',
        children: [
          { name: `update ${NEXT_MINOR_VERSION}`, category: 'Admin', description: 'Simulate update notification badge button' },
          { name: `current ${APP_VERSION}`, category: 'Admin', description: 'Simulate current application version' },
          { name: 'clear', category: 'Admin', description: 'Clear simulated current version' },
        ],
      },
      { name: 'clear', category: 'Admin', description: 'Clear all simulated version settings' },
      { name: 'status', category: 'Admin', description: 'View secret mode status' },
    ],
  },
  { name: 'logout', category: 'Admin', description: 'Exit Admin Mode and return to standard CLI' },
];
