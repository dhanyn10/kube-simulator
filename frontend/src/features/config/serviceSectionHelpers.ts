/**
 * Constants, validation, styling, and selector helpers for Service config sections.
 */

import { resolveNodeNamespace } from '@/domain/k8s/namespaceUtils';
import { resolveEffectiveWorkloadKind } from '@/lib/serviceTargetPortResolver';

export interface ServiceSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly toggleVisibility: (field: string) => void;
  readonly toggleYaml: (field: string) => void;
}

export type ServicePortFieldKey = 'port' | 'targetPort';

export interface ServiceTypeOption {
  value: 'ClusterIP' | 'NodePort' | 'LoadBalancer' | 'Headless';
  label: string;
  description: string;
  disabled?: boolean;
}

export interface SelectorDropdownOption {
  label: string;
  category: 'INGRESS' | 'POD' | 'DEPLOYMENT' | 'REPLICASET' | 'STATEFULSET';
  port?: number;
}

interface ServicePortFieldConfig {
  readonly title: string;
  readonly inputTestId: string;
  readonly errorTestId: string;
  readonly label: string;
  readonly hasYamlToggle: boolean;
}

export const SERVICE_TYPE_OPTIONS: ServiceTypeOption[] = [
  { value: 'ClusterIP', label: 'ClusterIP', description: 'Exposes service on an internal IP in the cluster (Default).' },
  { value: 'NodePort', label: 'NodePort', description: 'Exposes service on each Node’s IP at a static port.' },
  { value: 'LoadBalancer', label: 'LoadBalancer', description: 'Docker Desktop maps this to localhost; on clouds it uses an external load balancer.' },
  { value: 'Headless', label: 'Headless', description: 'No virtual IP allocated (clusterIP: None). Required for StatefulSet ordinal pod DNS.' },
];

const WORKLOAD_TYPES = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
export const SERVICE_PORT_MIN = 1;
export const SERVICE_PORT_MAX = 65535;
export const NODE_PORT_MIN = 30000;
export const NODE_PORT_MAX = 32767;
export const DEFAULT_SERVICE_PORT = 80;
export const NODE_PORT_PLACEHOLDER = `${NODE_PORT_MIN}-${NODE_PORT_MAX} (Optional)`;

export const PORT_FIELD_CONFIG: Record<ServicePortFieldKey, ServicePortFieldConfig> = {
  port: {
    title: 'Port',
    inputTestId: 'port-input',
    errorTestId: 'port-range-error',
    label: 'Port',
    hasYamlToggle: false,
  },
  targetPort: {
    title: 'Target Port',
    inputTestId: 'targetport-input',
    errorTestId: 'targetport-range-error',
    label: 'Target Port',
    hasYamlToggle: true,
  },
};

export const parseServicePortInput = (raw: string): number => {
  const parsed = Number(raw);
  return raw === '' || !Number.isFinite(parsed) ? DEFAULT_SERVICE_PORT : parsed;
};

export const isInvalidServicePort = (value: unknown): boolean => {
  if (value === undefined || value === '') return false;
  const port = Number(value);
  return !Number.isInteger(port) || port < SERVICE_PORT_MIN || port > SERVICE_PORT_MAX;
};

export const isInvalidNodePort = (value: unknown): boolean =>
  value !== undefined && (Number(value) < NODE_PORT_MIN || Number(value) > NODE_PORT_MAX);

export const getServiceTypeOptionClasses = (isDisabled: boolean, isSelected: boolean, colorMode: string): string => {
  if (isDisabled) {
    return 'opacity-50 cursor-not-allowed bg-slate-800/20';
  }
  if (isSelected) {
    if (colorMode === 'dark') {
      return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
    }
    return 'bg-amber-50 text-amber-800 border border-amber-200';
  }
  if (colorMode === 'dark') {
    return 'hover:bg-slate-800 hover:text-white';
  }
  return 'hover:bg-slate-100 hover:text-slate-900';
};

export const getWorkloadSelectorOptionClasses = (isSelected: boolean, colorMode: string): string =>
  getServiceTypeOptionClasses(false, isSelected, colorMode);

export const getDropdownTriggerClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-900/90 border-slate-700 text-slate-100 hover:border-slate-600 focus:border-amber-500/80'
    : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 focus:border-amber-500/80';

export const getDropdownMenuClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-900 border-slate-800 text-slate-200'
    : 'bg-white border-slate-200 text-slate-800';

export const getInputFieldClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-800 border-slate-700 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-800';

export const getCategoryBadgeClasses = (category: string): string =>
  category === 'INGRESS'
    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
    : 'bg-blue-500/10 text-blue-400 border border-blue-500/20';

const isNodeInServiceScope = (
  candidateNode: any,
  selectedNamespace: string,
  currentServiceType: string,
  nodes: any[]
): boolean => {
  if (currentServiceType === 'LoadBalancer' && candidateNode.type === 'Ingress') return true;
  const candidateNamespace = resolveNodeNamespace(candidateNode, nodes);
  return selectedNamespace === candidateNamespace;
};

const isSelectableWorkloadNode = (candidateNode: any, nodes?: any[]): boolean => {
  if (WORKLOAD_TYPES.has(candidateNode.type)) return true;
  if (candidateNode.type !== 'Pod') return false;
  if (!candidateNode.parentId && !candidateNode.data?.parentId) return true;
  const parentNode = nodes?.find((p) => p.id === (candidateNode.parentId || candidateNode.data?.parentId));
  return parentNode?.type === 'Namespace';
};

const getNodeLabel = (targetNode: any): string =>
  (targetNode.data?.label as string) || (targetNode.data?.baseName as string) || targetNode.id || '';

const toSelectorOption = (
  candidateNode: any,
  currentServiceType: string,
  nodes?: any[]
): SelectorDropdownOption | null => {
  const label = getNodeLabel(candidateNode);
  if (!label) return null;

  if (currentServiceType === 'LoadBalancer' && candidateNode.type === 'Ingress') {
    return { label, category: 'INGRESS' };
  }

  if (!isSelectableWorkloadNode(candidateNode, nodes)) return null;
  const isStateful = resolveEffectiveWorkloadKind(candidateNode) === 'StatefulSet';
  const category = (isStateful ? 'STATEFULSET' : candidateNode.type.toUpperCase()) as 'POD' | 'DEPLOYMENT' | 'REPLICASET' | 'STATEFULSET';
  const port = Number(candidateNode.data?.port) || undefined;
  return { label, category, port };
};

export const buildServiceSelectorOptions = (
  selectedNode: any,
  nodes: any[],
  currentServiceType: string
): SelectorDropdownOption[] => {
  const selectedNamespace = resolveNodeNamespace(selectedNode, nodes);
  const optionsMap = new Map<string, SelectorDropdownOption>();

  for (const candidateNode of nodes) {
    if (isNodeInServiceScope(candidateNode, selectedNamespace, currentServiceType, nodes)) {
      const selectorOption = toSelectorOption(candidateNode, currentServiceType, nodes);
      if (selectorOption && !optionsMap.has(selectorOption.label)) {
        optionsMap.set(selectorOption.label, selectorOption);
      }
    }
  }

  return Array.from(optionsMap.values());
};

export const resolveActiveIngressTargets = (
  data: any,
  currentServiceType: string,
  availableOptions: SelectorDropdownOption[]
): string[] => {
  if (currentServiceType !== 'LoadBalancer') return [];
  const validIngressLabels = new Set(
    availableOptions.filter((o) => o.category === 'INGRESS').map((o) => o.label)
  );
  if (Array.isArray(data.ingressTargets) && data.ingressTargets.length > 0) {
    return data.ingressTargets.filter((lbl: string) => validIngressLabels.has(lbl));
  }
  if (data.selector && validIngressLabels.has(data.selector)) {
    return [data.selector];
  }
  return [];
};

export const buildSelectorUpdatePatch = (
  opt: SelectorDropdownOption,
  data: any,
  activeIngressTargets: string[]
): Record<string, any> => {
  if (opt.category === 'INGRESS') {
    const nextIngressTargets = activeIngressTargets.includes(opt.label)
      ? activeIngressTargets.filter((t) => t !== opt.label)
      : [...activeIngressTargets, opt.label];
    return {
      selector: nextIngressTargets[0] || '',
      ingressTargets: nextIngressTargets.length > 0 ? nextIngressTargets : undefined,
    };
  }
  const isStateful = opt.category === 'STATEFULSET';
  const shouldAutoHeadless = isStateful && (!data.serviceType || data.serviceType === 'ClusterIP');

  return {
    selector: opt.label,
    ...(data.ingressTargets !== undefined ? { ingressTargets: undefined } : {}),
    ...(opt.port ? { targetPort: opt.port } : {}),
    ...(shouldAutoHeadless ? { serviceType: 'Headless' } : {}),
  };
};

export const resolveDisplaySelectorInfo = (
  currentSelector: string,
  availableOptions: SelectorDropdownOption[],
  activeIngressTargets: string[]
): {
  isSelectorValid: boolean;
  displaySelectorText: string;
  displayCategory: string | undefined;
} => {
  const selectedOptionObj = availableOptions.find((opt) => opt.label === currentSelector);
  const hasMultiIngress = activeIngressTargets.length > 0;
  const isSelectorValid = hasMultiIngress || Boolean(currentSelector && selectedOptionObj);

  let displaySelectorText = '---';
  if (hasMultiIngress) {
    displaySelectorText = activeIngressTargets.join(', ');
  } else if (isSelectorValid) {
    displaySelectorText = currentSelector;
  }

  const displayCategory = hasMultiIngress ? 'INGRESS' : selectedOptionObj?.category;
  return { isSelectorValid, displaySelectorText, displayCategory };
};

export const isTargetStatefulSet = (
  currentSelector: string,
  availableOptions: SelectorDropdownOption[],
  nodes: any[]
): boolean => {
  if (!currentSelector) return false;
  const targetOption = availableOptions.find((opt) => opt.label === currentSelector);
  if (targetOption?.category === 'STATEFULSET') return true;
  return nodes.some(
    (n) =>
      ((n.data?.label as string) === currentSelector || n.id === currentSelector || (n.data?.baseName as string) === currentSelector) &&
      resolveEffectiveWorkloadKind(n) === 'StatefulSet'
  );
};

export const collectServiceIssues = (data: any, nodes: any[]): string[] => {
  const issues: string[] = [];
  if (isInvalidServicePort(data.port)) issues.push('Port must be between 1 and 65535.');
  if (isInvalidServicePort(data.targetPort)) issues.push('Target Port must be between 1 and 65535.');

  const serviceType = data.serviceType || 'ClusterIP';
  if ((serviceType === 'NodePort' || serviceType === 'LoadBalancer') && isInvalidNodePort(data.nodePort)) {
    issues.push('NodePort must be between 30000 and 32767.');
  }

  const availableOptions = buildServiceSelectorOptions({ data }, nodes, serviceType);
  if (isTargetStatefulSet(data.selector || '', availableOptions, nodes) && serviceType !== 'Headless') {
    issues.push('StatefulSet target requires a Headless Service (clusterIP: None).');
  }
  return issues;
};
