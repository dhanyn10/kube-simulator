import { Cloud, Globe, Monitor } from 'lucide-react';
import { ConfigInput } from '@/features/ui/ConfigFieldControls';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import {
  classNames,
  DEFAULT_CLOUD_INGRESS_HOST,
  DEFAULT_LOCAL_INGRESS_HOST,
  type IngressEnvironment,
} from '@/lib/utils';
import {
  getButtonStyles,
  resolveVisibility,
  resolveVisibilityToggle,
  useIngressState,
  type IngressUpdateProps,
  type IngressVisibilityProps,
} from './IngressSectionShared';
import { IngressAccessHints } from './IngressAccessHints';

const ENVIRONMENT_OPTIONS: ReadonlyArray<{
  readonly value: IngressEnvironment;
  readonly label: string;
  readonly icon: typeof Monitor;
}> = [
  { value: 'local', label: 'Local', icon: Monitor },
  { value: 'cloud', label: 'Cloud', icon: Cloud },
];

export const IngressEnvironmentSection = ({ selectedNode, performUpdate }: IngressUpdateProps) => {
  const { colorMode, environment } = useIngressState(selectedNode);

  return (
    <ConfigSection title="Environment" icon={Globe}>
      <div className="flex gap-1.5">
        {ENVIRONMENT_OPTIONS.map((option) => {
          const isSelected = environment === option.value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              data-testid={`ingress-environment-${option.value}`}
              onClick={() => performUpdate({ ingressEnvironment: option.value })}
              className={classNames(
                'flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border text-[10px] font-mono transition-colors',
                getButtonStyles(isSelected, colorMode)
              )}
            >
              <Icon size={11} />
              {option.label}
            </button>
          );
        })}
      </div>
    </ConfigSection>
  );
};

export const IngressHostSection = ({ selectedNode, performUpdate, toggleVisibility, forceVisible }: IngressVisibilityProps) => {
  const { colorMode, data, isCloud, localAccess } = useIngressState(selectedNode);

  return (
    <ConfigSection
      title="Host"
      icon={Globe}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.host)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('host'))}
    >
      <ConfigInput
        value={data.ingressHost || ''}
        onChange={(e: any) => performUpdate({ ingressHost: e.target.value.toLowerCase() })}
        onBlur={(e: any) => performUpdate({ ingressHost: (e.target.value || '').trim() })}
        placeholder={isCloud ? DEFAULT_CLOUD_INGRESS_HOST : DEFAULT_LOCAL_INGRESS_HOST}
        colorMode={colorMode}
      />
      <IngressAccessHints access={localAccess} tlsSecretName={data.ingressTlsSecretName || ''} data={data} />
    </ConfigSection>
  );
};
