import { useFlowStore } from '@/store';
import { AlertTriangle, Network } from 'lucide-react';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { classNames } from '@/lib/utils';
import {
  DEFAULT_SERVICE_PORT,
  NODE_PORT_MAX,
  NODE_PORT_MIN,
  NODE_PORT_PLACEHOLDER,
  PORT_FIELD_CONFIG,
  SERVICE_PORT_MAX,
  SERVICE_PORT_MIN,
  getInputFieldClasses,
  isInvalidNodePort,
  isInvalidServicePort,
  parseServicePortInput,
} from './serviceSectionHelpers';
import type {
  ServicePortFieldKey,
  ServiceSectionProps,
} from './serviceSectionHelpers';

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
          className={classNames(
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
            className={classNames(
              'w-full text-[10px] p-2 rounded border outline-none font-mono',
              getInputFieldClasses(colorMode),
              isNodePortOutOfRange && '!border-rose-500 !focus:ring-rose-500/50'
            )}
          />
          {data.nodePort !== undefined && (
            <button
              type="button"
              onClick={() => performUpdate({ nodePort: undefined })}
              className={classNames(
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
