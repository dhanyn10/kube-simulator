import { useEffect, useRef, useState } from 'react';
import { useFlowStore } from '@/store';
import { Check, ChevronDown, Cloud, Code, Globe, Info, Monitor, Plus, Server, Shield } from 'lucide-react';
import { IngressPathsModal, resolveIngressClusterIpServices } from '@/components/Modals/IngressPathsModal';
import { ConfigInput, ConfigSection } from '@/components/UI/ConfigUI';
import {
  cn,
  DEFAULT_CLOUD_INGRESS_HOST,
  DEFAULT_LOCAL_INGRESS_HOST,
  isLocalhostHost,
  isValidRfc1123Host,
  normalizeIngressEnvironment,
  type IngressEnvironment,
} from '@/lib/utils';
import { resolveIngressLocalAccess, type IngressLocalAccess } from '@/lib/localAccess';

export interface IngressSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly toggleVisibility: (field: string) => void;
  readonly toggleYaml: (field: string) => void;
  readonly forceVisible?: boolean;
}

const resolveVisibility = (forceVisible: boolean | undefined, visible: boolean | undefined): boolean =>
  forceVisible === true || visible !== false;

const resolveVisibilityToggle = (
  forceVisible: boolean | undefined,
  onToggle: () => void
): (() => void) | undefined => (forceVisible ? undefined : onToggle);

const getButtonStyles = (isSelected: boolean, colorMode: 'dark' | 'light'): string => {
  if (isSelected) return 'bg-rose-500/20 text-rose-400 border-rose-500/40';
  return colorMode === 'dark'
    ? 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200'
    : 'bg-slate-100 text-slate-600 border-slate-200 hover:text-slate-900';
};

const getDropdownItemStyles = (isSelected: boolean, colorMode: 'dark' | 'light'): string => {
  if (isSelected) {
    return colorMode === 'dark'
      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
      : 'bg-rose-50 text-rose-800 border border-rose-200';
  }
  return colorMode === 'dark'
    ? 'hover:bg-slate-800 hover:text-white'
    : 'hover:bg-slate-100 hover:text-slate-900';
};

const useIngressState = (selectedNode: any) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges) as any[];
  const data = selectedNode.data || {};
  const environment = normalizeIngressEnvironment(data.ingressEnvironment);
  const localAccess = resolveIngressLocalAccess(selectedNode, nodes, edges, environment);
  return { colorMode, nodes, data, environment, isCloud: environment === 'cloud', localAccess };
};

const ENVIRONMENT_OPTIONS: ReadonlyArray<{
  readonly value: IngressEnvironment;
  readonly label: string;
  readonly icon: typeof Monitor;
}> = [
  { value: 'local', label: 'Local', icon: Monitor },
  { value: 'cloud', label: 'Cloud', icon: Cloud },
];

export const IngressEnvironmentSection = ({ selectedNode, performUpdate }: IngressSectionProps) => {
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
              className={cn(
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

const InvalidHostHint = () => (
  <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
    <span>Domain must contain valid DNS labels (e.g. localhost or app.example.com).</span>
  </div>
);

const LocalAccessHints = ({ access }: { readonly access: IngressLocalAccess }) => {
  const needsHostsEntry = isValidRfc1123Host(access.host) && !isLocalhostHost(access.host);

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-start gap-1 text-[9px] text-slate-400 leading-tight">
        <Info size={11} className="text-rose-400 shrink-0 mt-0.5" />
        <span>
          RFC 1123 DNS subdomain. Use <span className="font-mono text-rose-300">localhost</span> for Docker Desktop; it resolves to 127.0.0.1 without any hosts-file setup.
        </span>
      </div>
      <div className="text-[9px] text-slate-400 flex items-center gap-1 font-mono">
        <span>Access: {access.url}</span>
      </div>
      {!access.hasController && (
        <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
          <span>Connect a NodePort or LoadBalancer Service as the Ingress controller to open this from localhost.</span>
        </div>
      )}
      {access.hasController && !access.controllerPort && (
        <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
          <span>Controller Service {access.controllerServiceName} needs a valid nodePort (30000-32767) or port.</span>
        </div>
      )}
      {!isValidRfc1123Host(access.host) && <InvalidHostHint />}
      {needsHostsEntry && (
        <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
          <span>Add 127.0.0.1 {access.host} to your hosts file, or use localhost.</span>
        </div>
      )}
    </div>
  );
};

const CloudAccessHints = ({
  access,
  tlsSecretName,
}: {
  readonly access: IngressLocalAccess;
  readonly tlsSecretName: string;
}) => (
  <div className="mt-1.5 space-y-1">
    <div className="flex items-start gap-1 text-[9px] text-slate-400 leading-tight">
      <Info size={11} className="text-rose-400 shrink-0 mt-0.5" />
      <span>Public domain. Point the DNS record for this host to the Ingress controller LoadBalancer.</span>
    </div>
    <div className="text-[9px] text-slate-400 flex items-center gap-1 font-mono">
      <span>Access: {access.url}</span>
    </div>
    {isLocalhostHost(access.host) && (
      <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
        <span>Replace localhost with your public domain before deploying to cloud hosting.</span>
      </div>
    )}
    <div className="text-[9px] text-slate-400 flex items-center gap-1 font-mono">
      <span>
        {tlsSecretName
          ? `TLS Secret ${tlsSecretName} is referenced in spec.tls.`
          : 'Add a TLS Secret below to serve HTTPS.'}
      </span>
    </div>
    {!isValidRfc1123Host(access.host) && <InvalidHostHint />}
  </div>
);

const IngressAccessHints = ({
  access,
  tlsSecretName,
}: {
  readonly access: IngressLocalAccess;
  readonly tlsSecretName: string;
}) => {
  if (access.environment === 'cloud') {
    return <CloudAccessHints access={access} tlsSecretName={tlsSecretName} />;
  }
  return <LocalAccessHints access={access} />;
};

export const IngressHostSection = ({ selectedNode, performUpdate, toggleVisibility, forceVisible }: IngressSectionProps) => {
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
      <IngressAccessHints access={localAccess} tlsSecretName={data.ingressTlsSecretName || ''} />
    </ConfigSection>
  );
};

interface BackendDropdownProps {
  readonly colorMode: 'dark' | 'light';
  readonly serviceNames: string[];
  readonly currentBackend: string;
  readonly isValid: boolean;
  readonly onSelect: (name: string) => void;
}

const BackendDropdown = ({ colorMode, serviceNames, currentBackend, isValid, onSelect }: BackendDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all cursor-pointer shadow-sm',
          colorMode === 'dark'
            ? 'bg-slate-900/90 border-slate-700 text-slate-100 hover:border-slate-600'
            : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400'
        )}
      >
        <span className={cn('font-semibold truncate', isValid ? 'text-rose-500' : 'text-rose-400 tracking-widest')}>
          {isValid ? currentBackend : '---'}
        </span>
        <ChevronDown size={14} className={cn('opacity-60 shrink-0', isOpen && 'rotate-180')} />
      </button>
      {isOpen && (
        <div
          className={cn(
            'absolute left-0 right-0 top-full mt-1.5 z-50 rounded-md border shadow-xl p-1.5 space-y-1 max-h-56 overflow-y-auto',
            colorMode === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
          )}
        >
          {serviceNames.map((name) => {
            const isSelected = currentBackend === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onSelect(name);
                  setIsOpen(false);
                }}
                className={cn(
                  'w-full text-left p-2 rounded text-xs font-mono transition-colors cursor-pointer',
                  getDropdownItemStyles(isSelected, colorMode)
                )}
              >
                {name}
                {isSelected && <Check size={12} className="inline ml-1 text-rose-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const IngressBackendSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml, forceVisible }: IngressSectionProps) => {
  const { colorMode, nodes, data } = useIngressState(selectedNode);
  const { availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;
  const currentBackend = data.backendServiceName || '';
  const isValid = Boolean(currentBackend && availableServiceNames.includes(currentBackend));

  if (availableServiceNames.length === 0 || hasMultiplePaths) return null;

  return (
    <ConfigSection
      title="Backend Service (ClusterIP)"
      icon={Server}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.backendService)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('backendService'))}
      isYamlEnabled={data.yamlSettings?.backendService}
      onYamlToggle={() => toggleYaml('backendService')}
      disableYamlToggle={!currentBackend}
    >
      <BackendDropdown
        colorMode={colorMode}
        serviceNames={availableServiceNames}
        currentBackend={currentBackend}
        isValid={isValid}
        onSelect={(name) => {
          const updatedPaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length === 1
            ? [{ ...data.ingressPaths[0], serviceName: name }]
            : data.ingressPaths;
          performUpdate({
            backendServiceName: name,
            ...(updatedPaths ? { ingressPaths: updatedPaths } : {}),
          });
        }}
      />
    </ConfigSection>
  );
};

export const IngressTlsSection = ({ selectedNode, performUpdate }: IngressSectionProps) => {
  const { colorMode, data, isCloud } = useIngressState(selectedNode);
  if (!isCloud) return null;

  return (
    <ConfigSection title="TLS Secret" icon={Shield}>
      <ConfigInput
        value={data.ingressTlsSecretName || ''}
        onChange={(e: any) => performUpdate({ ingressTlsSecretName: e.target.value.toLowerCase() })}
        onBlur={(e: any) => performUpdate({ ingressTlsSecretName: (e.target.value || '').trim() })}
        placeholder="web-tls"
        colorMode={colorMode}
        data-testid="ingress-tls-secret"
      />
      <div className="mt-1.5 text-[9px] text-slate-400 leading-tight">
        Secret must exist in the same namespace with type{' '}
        <span className="font-mono text-rose-300">kubernetes.io/tls</span>.
      </div>
    </ConfigSection>
  );
};

export const IngressClassSection = ({ selectedNode, performUpdate, toggleVisibility, forceVisible }: IngressSectionProps) => {
  const { colorMode, data } = useIngressState(selectedNode);

  return (
    <ConfigSection
      title="Ingress Class"
      icon={Server}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.ingressClassName)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('ingressClassName'))}
    >
      <div className="flex gap-1.5 flex-wrap">
        {['nginx', 'traefik'].map((cls) => (
          <button
            key={cls}
            type="button"
            onClick={() => performUpdate({ ingressClassName: cls })}
            className={cn(
              'px-2 py-1 rounded text-[10px] font-mono border transition-colors',
              getButtonStyles((data.ingressClassName || 'nginx') === cls, colorMode)
            )}
          >
            {cls}
          </button>
        ))}
      </div>
    </ConfigSection>
  );
};

export const IngressPathSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml, forceVisible }: IngressSectionProps) => {
  const { colorMode, data } = useIngressState(selectedNode);
  const [isPathsModalOpen, setIsPathsModalOpen] = useState(false);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;

  return (
    <ConfigSection
      title="Path"
      icon={Code}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.path)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('path'))}
      isYamlEnabled={data.yamlSettings?.path}
      onYamlToggle={() => toggleYaml('path')}
      disableYamlToggle={!data.ingressPath && (!Array.isArray(data.ingressPaths) || data.ingressPaths.length === 0)}
    >
      <div className="space-y-2">
        {!hasMultiplePaths ? (
          <ConfigInput
            value={data.ingressPath || ''}
            onChange={(e: any) => performUpdate({ ingressPath: e.target.value })}
            placeholder="/"
            colorMode={colorMode}
          />
        ) : (
          <div className="space-y-1">
            {data.ingressPaths.map((pathRule: any) => (
              <div
                key={`block-path-${pathRule.id || pathRule.path}`}
                className={cn(
                  'block w-full px-2.5 py-1 rounded text-[10px] font-mono border',
                  colorMode === 'dark'
                    ? 'bg-slate-900 border-slate-800 text-rose-400'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                )}
              >
                <span className="font-semibold">{pathRule.path}</span>
                {pathRule.serviceName && (
                  <span className="text-[9px] opacity-70 ml-1">→ {pathRule.serviceName}</span>
                )}
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsPathsModalOpen(true)}
          className={cn(
            'w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border text-[11px] cursor-pointer',
            colorMode === 'dark'
              ? 'border-dashed border-slate-700 hover:border-rose-500/50 text-slate-300'
              : 'border-dashed border-slate-300 hover:border-rose-500/50 text-slate-600'
          )}
        >
          <Plus size={13} />
          <span>
            {hasMultiplePaths ? `Manage Paths (${data.ingressPaths.length} paths)` : 'Add more paths...'}
          </span>
        </button>
      </div>
      <IngressPathsModal
        isOpen={isPathsModalOpen}
        onClose={() => setIsPathsModalOpen(false)}
        ingressNode={selectedNode}
        onSave={(paths) => {
          performUpdate({
            ingressPaths: paths,
            ingressPath: paths[0]?.path || data.ingressPath || '/',
            backendServiceName: paths[0]?.serviceName || data.backendServiceName,
            servicePort: paths[0]?.servicePort || data.servicePort || 80,
          });
        }}
      />
    </ConfigSection>
  );
};
