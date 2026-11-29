import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { useFlowStore } from '@/store';
import { AlertTriangle, Box, Check, ChevronDown, Network, Server } from 'lucide-react';
import { ConfigSection } from '@/components/UI/ConfigUI';
import { ValidationSummary } from '@/components/UI/ValidationSummary';
import { cn } from '@/lib/utils';
import { resolveNodeNamespace } from '@/lib/namespaceUtils';
import { ExternalTrafficPolicySection, EntryNodeSection } from './ServiceWorkerConfigSections';

export interface ServiceSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly toggleVisibility: (field: string) => void;
  readonly toggleYaml: (field: string) => void;
}

type SetBooleanDispatch = React.Dispatch<React.SetStateAction<boolean>>;
type ServicePortFieldKey = 'port' | 'targetPort';

interface ServiceTypeOption {
  value: 'ClusterIP' | 'NodePort' | 'LoadBalancer' | 'Headless';
  label: string;
  description: string;
  disabled?: boolean;
}

interface SelectorDropdownOption {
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
const SERVICE_PORT_MIN = 1;
const SERVICE_PORT_MAX = 65535;
const NODE_PORT_MIN = 30000;
const NODE_PORT_MAX = 32767;
const DEFAULT_SERVICE_PORT = 80;
const NODE_PORT_PLACEHOLDER = `${NODE_PORT_MIN}-${NODE_PORT_MAX} (Optional)`;

const PORT_FIELD_CONFIG: Record<ServicePortFieldKey, ServicePortFieldConfig> = {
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

const parseServicePortInput = (raw: string): number => {
  const parsed = Number(raw);
  return raw === '' || !Number.isFinite(parsed) ? DEFAULT_SERVICE_PORT : parsed;
};

const isInvalidServicePort = (value: unknown): boolean => {
  if (value === undefined || value === '') return false;
  const port = Number(value);
  return !Number.isInteger(port) || port < SERVICE_PORT_MIN || port > SERVICE_PORT_MAX;
};

const isInvalidNodePort = (value: unknown): boolean =>
  value !== undefined && (Number(value) < NODE_PORT_MIN || Number(value) > NODE_PORT_MAX);

const getServiceTypeOptionClasses = (isDisabled: boolean, isSelected: boolean, colorMode: string): string => {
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

const getWorkloadSelectorOptionClasses = (isSelected: boolean, colorMode: string): string =>
  getServiceTypeOptionClasses(false, isSelected, colorMode);

const getDropdownTriggerClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-900/90 border-slate-700 text-slate-100 hover:border-slate-600 focus:border-amber-500/80'
    : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 focus:border-amber-500/80';

const getDropdownMenuClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-900 border-slate-800 text-slate-200'
    : 'bg-white border-slate-200 text-slate-800';

const getInputFieldClasses = (colorMode: string): string =>
  colorMode === 'dark'
    ? 'bg-slate-800 border-slate-700 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-800';

const getCategoryBadgeClasses = (category: string): string =>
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
  const isStateful = candidateNode.type === 'StatefulSet' || candidateNode.data?.workloadType === 'StatefulSet';
  const category = (isStateful ? 'STATEFULSET' : candidateNode.type.toUpperCase()) as 'POD' | 'DEPLOYMENT' | 'REPLICASET' | 'STATEFULSET';
  const port = Number(candidateNode.data?.port) || undefined;
  return { label, category, port };
};

const buildServiceSelectorOptions = (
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

const resolveActiveIngressTargets = (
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

const buildSelectorUpdatePatch = (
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

const resolveDisplaySelectorInfo = (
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

const isTargetStatefulSet = (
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
      (n.type === 'StatefulSet' || n.data?.workloadType === 'StatefulSet')
  );
};

const useCloseDropdownOnOutsideClick = (
  dropdownRef: React.RefObject<HTMLDivElement | null>,
  setIsOpen: SetBooleanDispatch
): void => {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    globalThis.document.addEventListener('mousedown', handleClickOutside);
    return () => globalThis.document.removeEventListener('mousedown', handleClickOutside);
  }, [dropdownRef, setIsOpen]);
};

interface ServiceDropdownShellProps {
  readonly colorMode: string;
  readonly dropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly trigger: React.ReactNode;
  readonly children: React.ReactNode;
  readonly menuClassName?: string;
}

/** Shared trigger/menu shell for Service dropdowns. */
const ServiceDropdownShell = ({
  colorMode,
  dropdownRef,
  isOpen,
  onToggle,
  trigger,
  children,
  menuClassName,
}: ServiceDropdownShellProps) => (
  <div ref={dropdownRef} className="relative w-full">
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all cursor-pointer shadow-sm',
        getDropdownTriggerClasses(colorMode)
      )}
    >
      {trigger}
      <ChevronDown size={14} className={cn('transition-transform duration-200 opacity-60 shrink-0', isOpen && 'rotate-180')} />
    </button>

    {isOpen && (
      <div
        className={cn(
          'absolute left-0 right-0 top-full mt-1.5 z-50 rounded-md border shadow-xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100',
          getDropdownMenuClasses(colorMode),
          menuClassName
        )}
      >
        {children}
      </div>
    )}
  </div>
);

interface ServiceDropdownState {
  readonly isOpen: boolean;
  readonly dropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly toggle: () => void;
  readonly close: () => void;
}

const useServiceDropdownState = (): ServiceDropdownState => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useCloseDropdownOnOutsideClick(dropdownRef, setIsOpen);

  return {
    isOpen,
    dropdownRef,
    toggle: () => setIsOpen((prev) => !prev),
    close: () => setIsOpen(false),
  };
};

const ServiceTypeOptionItem = ({
  option,
  currentServiceType,
  colorMode,
  onSelect,
}: {
  option: ServiceTypeOption;
  currentServiceType: string;
  colorMode: string;
  onSelect: (value: ServiceTypeOption['value']) => void;
}) => {
  const isSelected = currentServiceType === option.value;
  const isDisabled = Boolean(option.disabled);

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled) onSelect(option.value);
      }}
      className={cn(
        'w-full text-left p-2 rounded text-xs transition-colors flex items-start justify-between gap-2 group',
        getServiceTypeOptionClasses(isDisabled, isSelected, colorMode)
      )}
    >
      <div className="space-y-0.5 pr-1">
        <div className="flex items-center gap-1.5 font-medium font-mono flex-wrap">
          <span>{option.label}</span>
          {isDisabled && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] rounded font-sans uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
              Disabled
            </span>
          )}
        </div>
        <p className="text-[10px] opacity-60 leading-tight font-sans">{option.description}</p>
      </div>
      {isSelected && <Check size={14} className="text-amber-500 shrink-0 mt-0.5" />}
    </button>
  );
};

const ServiceTypeDropdownTrigger = ({ label }: { readonly label: string }) => (
  <div className="flex items-center gap-2">
    <span className="font-semibold text-amber-500">{label}</span>
  </div>
);

interface ServiceTypeDropdownMenuProps {
  readonly currentServiceType: string;
  readonly colorMode: string;
  readonly onSelect: (value: ServiceTypeOption['value']) => void;
}

const ServiceTypeDropdownMenu = ({ currentServiceType, colorMode, onSelect }: ServiceTypeDropdownMenuProps) => (
  <>
    {SERVICE_TYPE_OPTIONS.map((option) => (
      <ServiceTypeOptionItem
        key={option.value}
        option={option}
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        onSelect={onSelect}
      />
    ))}
  </>
);

const ServiceTypeDropdown = ({
  currentServiceType,
  colorMode,
  performUpdate,
}: {
  currentServiceType: string;
  colorMode: string;
  performUpdate: (updates: any) => void;
}) => {
  const selectedServiceTypeOption =
    SERVICE_TYPE_OPTIONS.find((opt) => opt.value === currentServiceType) || SERVICE_TYPE_OPTIONS[0];
  const { isOpen, dropdownRef, toggle, close } = useServiceDropdownState();

  return (
    <ServiceDropdownShell
      colorMode={colorMode}
      dropdownRef={dropdownRef}
      isOpen={isOpen}
      onToggle={toggle}
      trigger={<ServiceTypeDropdownTrigger label={selectedServiceTypeOption.label} />}
    >
      <ServiceTypeDropdownMenu
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        onSelect={(value) => {
          performUpdate({ serviceType: value });
          close();
        }}
      />
    </ServiceDropdownShell>
  );
};

const ServiceSelectorOptionItem = ({
  opt,
  activeIngressTargets,
  currentSelector,
  colorMode,
  onSelect,
}: {
  opt: SelectorDropdownOption;
  activeIngressTargets: string[];
  currentSelector: string;
  colorMode: string;
  onSelect: (opt: SelectorDropdownOption) => void;
}) => {
  const isSelected =
    opt.category === 'INGRESS'
      ? activeIngressTargets.includes(opt.label)
      : currentSelector === opt.label;

  return (
    <button
      type="button"
      onClick={() => onSelect(opt)}
      className={cn(
        'w-full text-left p-2 rounded text-xs transition-colors flex items-center justify-between gap-2 font-mono group cursor-pointer',
        getWorkloadSelectorOptionClasses(isSelected, colorMode)
      )}
    >
      <span className="truncate">{opt.label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={cn(
            'text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded tracking-wider',
            getCategoryBadgeClasses(opt.category)
          )}
        >
          {opt.category}
        </span>
        {isSelected && <Check size={14} className="text-amber-500 shrink-0" />}
      </div>
    </button>
  );
};

interface ServiceSelectorDropdownTriggerProps {
  readonly displaySelectorText: string;
  readonly displayCategory: string | undefined;
  readonly isSelectorValid: boolean;
}

const ServiceSelectorDropdownTrigger = ({
  displaySelectorText,
  displayCategory,
  isSelectorValid,
}: ServiceSelectorDropdownTriggerProps) => (
  <div className="flex items-center gap-2 overflow-hidden">
    <span
      className={cn(
        'font-semibold truncate',
        isSelectorValid ? 'text-amber-500' : 'text-rose-400 font-mono tracking-widest'
      )}
    >
      {displaySelectorText}
    </span>
    {displayCategory && (
      <span
        className={cn(
          'text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded tracking-wider shrink-0',
          getCategoryBadgeClasses(displayCategory)
        )}
      >
        {displayCategory}
      </span>
    )}
  </div>
);

interface ServiceSelectorDropdownMenuProps {
  readonly availableOptions: SelectorDropdownOption[];
  readonly activeIngressTargets: string[];
  readonly currentSelector: string;
  readonly colorMode: string;
  readonly onSelect: (opt: SelectorDropdownOption) => void;
}

const ServiceSelectorDropdownMenu = ({
  availableOptions,
  activeIngressTargets,
  currentSelector,
  colorMode,
  onSelect,
}: ServiceSelectorDropdownMenuProps) => (
  <>
    {availableOptions.map((opt) => (
      <ServiceSelectorOptionItem
        key={`${opt.category}-${opt.label}`}
        opt={opt}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        colorMode={colorMode}
        onSelect={onSelect}
      />
    ))}
  </>
);

const ServiceSelectorDropdown = ({
  availableOptions,
  activeIngressTargets,
  currentSelector,
  data,
  colorMode,
  performUpdate,
}: {
  availableOptions: SelectorDropdownOption[];
  activeIngressTargets: string[];
  currentSelector: string;
  data: any;
  colorMode: string;
  performUpdate: (updates: any) => void;
}) => {
  const { isSelectorValid, displaySelectorText, displayCategory } = resolveDisplaySelectorInfo(
    currentSelector,
    availableOptions,
    activeIngressTargets
  );
  const { isOpen, dropdownRef, toggle, close } = useServiceDropdownState();

  return (
    <ServiceDropdownShell
      colorMode={colorMode}
      dropdownRef={dropdownRef}
      isOpen={isOpen}
      onToggle={toggle}
      menuClassName="max-h-56 overflow-y-auto"
      trigger={
        <ServiceSelectorDropdownTrigger
          displaySelectorText={displaySelectorText}
          displayCategory={displayCategory}
          isSelectorValid={isSelectorValid}
        />
      }
    >
      <ServiceSelectorDropdownMenu
        availableOptions={availableOptions}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        colorMode={colorMode}
        onSelect={(selectedOpt) => {
          performUpdate(buildSelectorUpdatePatch(selectedOpt, data, activeIngressTargets));
          if (selectedOpt.category !== 'INGRESS') close();
        }}
      />
    </ServiceDropdownShell>
  );
};

export const HeadlessRecommendationBanner = ({
  colorMode,
  targetSelector,
  onSwitchToHeadless,
}: {
  colorMode: string;
  targetSelector: string;
  onSwitchToHeadless: () => void;
}) => (
  <div
    data-testid="headless-recommendation-banner"
    className={cn(
      'p-2.5 rounded-lg border text-xs leading-tight flex flex-col gap-2',
      colorMode === 'dark'
        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
        : 'bg-amber-50 border-amber-200 text-amber-800'
    )}
  >
    <div className="flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
      <div className="space-y-1">
        <div className="font-semibold text-xs">Headless Service Recommendation</div>
        <p className="text-[11px] opacity-90 leading-relaxed font-sans">
          Targeting StatefulSet &quot;{targetSelector}&quot;. StatefulSets require a Headless Service (clusterIP: None) for pod ordinal DNS resolution.
        </p>
      </div>
    </div>
    <button
      type="button"
      data-testid="switch-to-headless-btn"
      onClick={onSwitchToHeadless}
      className={cn(
        'self-start px-2.5 py-1 rounded text-[11px] font-semibold transition-colors border shadow-sm',
        colorMode === 'dark'
          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-500/40'
          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
      )}
    >
      Switch to Headless Mode
    </button>
  </div>
);

const collectServiceIssues = (data: any, nodes: any[]): string[] => {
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

/** Compact pre-deploy checklist shown at the bottom of Service Settings. */
export const ServiceValidationSummary = ({ selectedNode }: { readonly selectedNode: any }) => {
  const nodes = useFlowStore((state) => state.nodes);
  const issues = collectServiceIssues(selectedNode.data, nodes);

  return (
    <ValidationSummary
      testId="service-validation-summary"
      resourceLabel="Service"
      issueKeyPrefix="service-issue"
      issues={issues}
    />
  );
};

export const ServiceTypeSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';

  return (
    <ConfigSection
      title="Service Type"
      icon={Server}
      isVisible={data.displaySettings?.serviceType}
      onToggle={() => toggleVisibility('serviceType')}
      isYamlEnabled={data.yamlSettings?.serviceType}
      onYamlToggle={() => toggleYaml('serviceType')}
    >
      <ServiceTypeDropdown
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        performUpdate={performUpdate}
      />
    </ConfigSection>
  );
};

type ServicePortFieldProps = ServiceSectionProps & { readonly field: ServicePortFieldKey };

const ServicePortFieldSection = ({ field, selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServicePortFieldProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = selectedNode.data;
  const config = PORT_FIELD_CONFIG[field];
  const isOutOfRange = isInvalidServicePort(data[field]);
  const yamlToggleProps = config.hasYamlToggle
    ? {
        isYamlEnabled: data.yamlSettings?.[field],
        onYamlToggle: () => toggleYaml(field),
        disableYamlToggle: !data[field],
      }
    : {};

  return (
    <ConfigSection
      title={config.title}
      icon={Network}
      isVisible={data.displaySettings?.[field]}
      onToggle={() => toggleVisibility(field)}
      {...yamlToggleProps}
    >
      <div className="space-y-2">
        <input
          type="number"
          min={SERVICE_PORT_MIN}
          max={SERVICE_PORT_MAX}
          value={data[field] ?? DEFAULT_SERVICE_PORT}
          onChange={(e: any) => performUpdate({ [field]: parseServicePortInput(e.target.value) })}
          aria-invalid={isOutOfRange}
          data-testid={config.inputTestId}
          className={cn(
            'w-full text-[10px] p-2 rounded border outline-none font-mono',
            getInputFieldClasses(colorMode),
            isOutOfRange && '!border-rose-500 !focus:ring-rose-500/50'
          )}
        />
        {isOutOfRange && (
          <div
            data-testid={config.errorTestId}
            className="flex items-center gap-1.5 text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2 py-1 font-sans"
          >
            <AlertTriangle size={12} className="shrink-0 text-rose-400" />
            <span>{config.label} must be between 1 and 65535</span>
          </div>
        )}
      </div>
    </ConfigSection>
  );
};

export const ServicePortSection = (props: ServiceSectionProps) => <ServicePortFieldSection field="port" {...props} />;

export const ServiceTargetPortSection = (props: ServiceSectionProps) => <ServicePortFieldSection field="targetPort" {...props} />;

export const ServiceSelectorSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  const availableOptions = buildServiceSelectorOptions(selectedNode, nodes, currentServiceType);
  if (availableOptions.length === 0) return null;

  const activeIngressTargets = resolveActiveIngressTargets(data, currentServiceType, availableOptions);
  const currentSelector = data.selector || '';
  const title =
    currentServiceType === 'LoadBalancer' &&
    (activeIngressTargets.length > 0 ||
      availableOptions.some((opt) => opt.category === 'INGRESS' && opt.label === currentSelector))
      ? 'Routing Target'
      : 'Selector (app)';

  return (
    <ConfigSection
      title={title}
      icon={Box}
      isVisible={data.displaySettings?.selector}
      onToggle={() => toggleVisibility('selector')}
      isYamlEnabled={data.yamlSettings?.selector}
      onYamlToggle={() => toggleYaml('selector')}
      disableYamlToggle={!data.selector}
    >
      <ServiceSelectorDropdown
        availableOptions={availableOptions}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        data={data}
        colorMode={colorMode}
        performUpdate={performUpdate}
      />
    </ConfigSection>
  );
};

export const ServiceNodePortSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  if (currentServiceType !== 'NodePort' && currentServiceType !== 'LoadBalancer') return null;

  const isNodePortOutOfRange = isInvalidNodePort(data.nodePort);

  return (
    <ConfigSection
      title="NodePort"
      icon={Network}
      isVisible={data.displaySettings?.nodePort}
      onToggle={() => toggleVisibility('nodePort')}
      isYamlEnabled={data.yamlSettings?.nodePort}
      onYamlToggle={() => toggleYaml('nodePort')}
      disableYamlToggle={!data.nodePort}
    >
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={NODE_PORT_MIN}
            max={NODE_PORT_MAX}
            value={data.nodePort ?? ''}
            onChange={(e: any) => performUpdate({ nodePort: e.target.value ? Number.parseInt(e.target.value, 10) : undefined })}
            placeholder={NODE_PORT_PLACEHOLDER}
            className={cn(
              'w-full text-[10px] p-2 rounded border outline-none font-mono',
              getInputFieldClasses(colorMode),
              isNodePortOutOfRange && '!border-rose-500 !focus:ring-rose-500/50'
            )}
          />
          {data.nodePort !== undefined && (
            <button
              type="button"
              onClick={() => performUpdate({ nodePort: undefined })}
              className={cn(
                'px-2 py-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap',
                colorMode === 'dark'
                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
              title="Reset to automatic NodePort allocation"
              data-testid="nodeport-auto-btn"
            >
              Auto
            </button>
          )}
        </div>

        <div className="space-y-1 pt-0.5">
          <input
            type="range"
            min={NODE_PORT_MIN}
            max={NODE_PORT_MAX}
            step={1}
            value={data.nodePort ?? NODE_PORT_MIN}
            onChange={(e: any) => performUpdate({ nodePort: Number.parseInt(e.target.value, 10) })}
            className="w-full h-1.5 bg-slate-700/60 rounded-lg appearance-none cursor-pointer accent-purple-500"
            data-testid="nodeport-range-slider"
          />
          <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
            <span>{NODE_PORT_MIN}</span>
            <span className="text-[10px] text-purple-400 font-semibold font-sans">
              {data.nodePort ? `Port: ${data.nodePort}` : `Auto (${NODE_PORT_MIN} - ${NODE_PORT_MAX})`}
            </span>
            <span>{NODE_PORT_MAX}</span>
          </div>
        </div>

        {isNodePortOutOfRange && (
          <div
            data-testid="nodeport-range-error"
            className="mt-1 flex items-center gap-1.5 text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2 py-1 font-sans"
          >
            <AlertTriangle size={12} className="shrink-0 text-rose-400" />
            <span>NodePort must be between 30000 and 32767</span>
          </div>
        )}
      </div>
    </ConfigSection>
  );
};

interface ServiceHeadlessSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

export const ServiceHeadlessSection = ({ selectedNode, performUpdate }: ServiceHeadlessSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  const availableOptions = buildServiceSelectorOptions(selectedNode, nodes, currentServiceType);

  if (!isTargetStatefulSet(data.selector || '', availableOptions, nodes) || currentServiceType === 'Headless') {
    return null;
  }

  return (
    <HeadlessRecommendationBanner
      colorMode={colorMode}
      targetSelector={data.selector || ''}
      onSwitchToHeadless={() => performUpdate({ serviceType: 'Headless' })}
    />
  );
};

interface ServiceCoreSectionsProps extends ServiceSectionProps {
  readonly showHeadlessBanner?: boolean;
}

/** Core fields shared by the compact sidebar and the modal General tab. */
export const ServiceCoreSections = ({ showHeadlessBanner, ...props }: ServiceCoreSectionsProps) => (
  <>
    <ServiceTypeSection {...props} />
    {showHeadlessBanner && <ServiceHeadlessSection {...props} />}
    <ServicePortSection {...props} />
    <ServiceTargetPortSection {...props} />
    <ServiceSelectorSection {...props} />
  </>
);

export const ServiceGeneralSection = (props: ServiceSectionProps) => (
  <>
    <ServiceCoreSections {...props} showHeadlessBanner />
    <ServiceValidationSummary selectedNode={props.selectedNode} />
  </>
);

export const ServiceExposureSection = (props: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = props.selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  if (currentServiceType !== 'NodePort' && currentServiceType !== 'LoadBalancer') return null;

  return (
    <>
      <ServiceNodePortSection {...props} />
      <ExternalTrafficPolicySection
        data={data}
        colorMode={colorMode}
        performUpdate={props.performUpdate}
        toggleVisibility={props.toggleVisibility}
        toggleYaml={props.toggleYaml}
      />
      {currentServiceType === 'NodePort' && (
        <EntryNodeSection
          data={data}
          colorMode={colorMode}
          performUpdate={props.performUpdate}
          toggleVisibility={props.toggleVisibility}
        />
      )}
    </>
  );
};
