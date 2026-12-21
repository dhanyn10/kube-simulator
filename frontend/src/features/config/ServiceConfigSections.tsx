import { useFlowStore } from '@/store';
import { AlertTriangle, Box, Network, Server } from 'lucide-react';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { ValidationSummary } from '@/features/ui/ValidationSummary';
import { cn } from '@/lib/utils';
import {
  ExternalTrafficPolicySection,
  EntryNodeSection,
} from './ServiceWorkerConfigSections';
import {
  DEFAULT_SERVICE_PORT,
  NODE_PORT_MAX,
  NODE_PORT_MIN,
  NODE_PORT_PLACEHOLDER,
  PORT_FIELD_CONFIG,
  SERVICE_PORT_MAX,
  SERVICE_PORT_MIN,
  buildServiceSelectorOptions,
  collectServiceIssues,
  getInputFieldClasses,
  isInvalidNodePort,
  isInvalidServicePort,
  isTargetStatefulSet,
  parseServicePortInput,
  resolveActiveIngressTargets,
} from './serviceSectionHelpers';
import type {
  ServicePortFieldKey,
  ServiceSectionProps,
} from './serviceSectionHelpers';
import {
  ServiceSelectorDropdown,
  ServiceTypeDropdown,
} from './ServiceDropdownControls';

export { SERVICE_TYPE_OPTIONS } from './serviceSectionHelpers';
export type { ServiceSectionProps } from './serviceSectionHelpers';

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
