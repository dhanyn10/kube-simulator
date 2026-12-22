import type { CommandSpecNode } from './types';
import {
  getDeploymentNames,
  getPodNames,
  getRoleNames,
  getRoleBindingNames,
  getConfigMapNames,
  getSecretNames,
} from './canvasNames';
import {
  NO_DEPLOYMENT_REASON,
  NO_POD_REASON,
  NO_ROLE_REASON,
  NO_ROLEBINDING_REASON,
  NO_CONFIGMAP_REASON,
  NO_SECRET_REASON,
} from './catalogSuggestions';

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
