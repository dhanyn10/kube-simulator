import { useEffect, useRef, useState } from 'react';
import { useFlowStore } from '@/store';
import { AlertTriangle, Check, ChevronDown, Cloud, Code, Globe, Info, Monitor, Plus, Server, Shield } from 'lucide-react';
import {
  createSingleIngressPathPatch,
  getDuplicateIngressPaths,
  getIngressPathRowErrors,
  getIngressPortError,
  resolveIngressClusterIpServices,
} from '@/lib/ingressPaths';
import { ConfigInput, ConfigSection } from '@/components/UI/ConfigUI';
import {
  cn,
  DEFAULT_CLOUD_INGRESS_HOST,
  DEFAULT_LOCAL_INGRESS_HOST,
  isLocalhostHost,
  isValidRfc1123Host,
  normalizeIngressEnvironment,
  normalizeIngressPath,
  type IngressEnvironment,
} from '@/lib/utils';
import { resolveIngressLocalAccess, type IngressLocalAccess } from '@/lib/localAccess';

interface IngressNodeProps {
  readonly selectedNode: any;
}

interface IngressUpdateProps extends IngressNodeProps {
  readonly performUpdate: (updates: any) => void;
}

interface IngressVisibilityProps extends IngressUpdateProps {
  readonly toggleVisibility: (field: string) => void;
  readonly forceVisible?: boolean;
}

interface IngressYamlProps extends IngressVisibilityProps {
  readonly toggleYaml: (field: string) => void;
}

interface IngressTlsSectionProps extends IngressUpdateProps {
  readonly toggleYaml: (field: string) => void;
}

interface IngressPathSectionProps extends IngressVisibilityProps {
  readonly onOpenPathsSettings?: () => void;
}

/** Full prop set accepted by the compact Ingress settings sidebar. */
export type IngressSectionProps = IngressYamlProps & {
  readonly onOpenPathsSettings?: () => void;
};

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

const buildAccessUrls = (data: any, access: IngressLocalAccess): string[] => {
  const paths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 0
    ? data.ingressPaths.map((rule: any) => rule.path || '/')
    : [access.path];
  const scheme = access.environment === 'cloud' && access.usesTls ? 'https' : 'http';
  const port = access.environment !== 'cloud' && access.controllerPort ? `:${access.controllerPort}` : '';
  return paths.map((path) => `${scheme}://${access.host}${port}${normalizeIngressPath(path)}`);
};

const AccessUrlList = ({ urls }: { readonly urls: string[] }) => (
  <div className="mt-1 space-y-0.5">
    {urls.map((url, index) => (
      <div key={`ingress-access-url-${url}-${index}`} className="text-[9px] text-slate-400 font-mono break-all">
        Access: {url}
      </div>
    ))}
  </div>
);

const LocalAccessHints = ({
  access,
  urls,
}: {
  readonly access: IngressLocalAccess;
  readonly urls: string[];
}) => {
  const needsHostsEntry = isValidRfc1123Host(access.host) && !isLocalhostHost(access.host);

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-start gap-1 text-[9px] text-slate-400 leading-tight">
        <Info size={11} className="text-rose-400 shrink-0 mt-0.5" />
        <span>
          RFC 1123 DNS subdomain. Use <span className="font-mono text-rose-300">localhost</span> for Docker Desktop; it resolves to 127.0.0.1 without any hosts-file setup.
        </span>
      </div>
      <AccessUrlList urls={urls} />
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

const resolveTlsHint = (access: IngressLocalAccess, tlsSecretName: string): string => {
  if (access.usesTls) return `TLS Secret ${tlsSecretName} is referenced in spec.tls.`;
  if (tlsSecretName.trim()) return 'TLS Secret is excluded from YAML; HTTPS is disabled.';
  return 'No TLS Secret yet; HTTPS is disabled and access uses http://.';
};

const CloudAccessHints = ({
  access,
  tlsSecretName,
  urls,
}: {
  readonly access: IngressLocalAccess;
  readonly tlsSecretName: string;
  readonly urls: string[];
}) => (
  <div className="mt-1.5 space-y-1">
    <div className="flex items-start gap-1 text-[9px] text-slate-400 leading-tight">
      <Info size={11} className="text-rose-400 shrink-0 mt-0.5" />
      <span>Public domain. Point the DNS record for this host to the Ingress controller LoadBalancer.</span>
    </div>
    <AccessUrlList urls={urls} />
    {isLocalhostHost(access.host) && (
      <div className="text-[9px] text-amber-400 flex items-center gap-1 font-mono">
        <span>Replace localhost with your public domain before deploying to cloud hosting.</span>
      </div>
    )}
    <div className="text-[9px] text-slate-400 flex items-center gap-1 font-mono">
      <span>{resolveTlsHint(access, tlsSecretName)}</span>
    </div>
    {!isValidRfc1123Host(access.host) && <InvalidHostHint />}
  </div>
);

const IngressAccessHints = ({
  access,
  tlsSecretName,
  data,
}: {
  readonly access: IngressLocalAccess;
  readonly tlsSecretName: string;
  readonly data: any;
}) => {
  const urls = buildAccessUrls(data, access);
  if (access.environment === 'cloud') {
    return <CloudAccessHints access={access} tlsSecretName={tlsSecretName} urls={urls} />;
  }
  return <LocalAccessHints access={access} urls={urls} />;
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

interface BackendDropdownProps {
  readonly colorMode: 'dark' | 'light';
  readonly serviceNames: string[];
  readonly currentBackend: string;
  readonly isValid: boolean;
  readonly disabled?: boolean;
  readonly onSelect: (name: string) => void;
}

const BackendDropdown = ({ colorMode, serviceNames, currentBackend, isValid, disabled = false, onSelect }: BackendDropdownProps) => {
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
        disabled={disabled}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={cn(
          'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all shadow-sm',
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer',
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

export const IngressBackendSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml, forceVisible }: IngressYamlProps) => {
  const { colorMode, nodes, data } = useIngressState(selectedNode);
  const { availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;
  const backendInYaml = data.yamlSettings?.backendService !== false;
  const currentBackend = backendInYaml ? data.backendServiceName || '' : '';
  const isValid = Boolean(currentBackend && availableServiceNames.includes(currentBackend));

  if (availableServiceNames.length === 0 || hasMultiplePaths) return null;

  return (
    <ConfigSection
      title="Backend Service (ClusterIP)"
      icon={Server}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.backendService)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('backendService'))}
      isYamlEnabled={backendInYaml}
      onYamlToggle={() => toggleYaml('backendService')}
      disableYamlToggle={!data.backendServiceName}
    >
      <BackendDropdown
        colorMode={colorMode}
        serviceNames={availableServiceNames}
        currentBackend={currentBackend}
        isValid={isValid}
        disabled={!backendInYaml}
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

export const IngressTlsSection = ({ selectedNode, performUpdate, toggleYaml }: IngressTlsSectionProps) => {
  const { colorMode, data, isCloud } = useIngressState(selectedNode);
  if (!isCloud) return null;

  const tlsInYaml = data.yamlSettings?.tls !== false;

  return (
    <ConfigSection
      title="TLS Secret"
      icon={Shield}
      isYamlEnabled={tlsInYaml}
      onYamlToggle={() => toggleYaml('tls')}
      disableYamlToggle={!data.ingressTlsSecretName}
    >
      <ConfigInput
        value={data.ingressTlsSecretName || ''}
        onChange={(e: any) => performUpdate({ ingressTlsSecretName: e.target.value.toLowerCase() })}
        onBlur={(e: any) => performUpdate({ ingressTlsSecretName: (e.target.value || '').trim() })}
        placeholder="web-tls"
        colorMode={colorMode}
        data-testid="ingress-tls-secret"
        disabled={!tlsInYaml}
      />
      <div className="mt-1.5 text-[9px] text-slate-400 leading-tight">
        Secret must exist in the same namespace with type{' '}
        <span className="font-mono text-rose-300">kubernetes.io/tls</span>.
      </div>
    </ConfigSection>
  );
};

export const IngressClassSection = ({ selectedNode, performUpdate, toggleVisibility, forceVisible }: IngressVisibilityProps) => {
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

export const IngressPathSection = ({
  selectedNode,
  performUpdate,
  toggleVisibility,
  onOpenPathsSettings,
  forceVisible,
}: IngressPathSectionProps) => {
  const { colorMode, data } = useIngressState(selectedNode);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;

  return (
    <ConfigSection
      title="Path"
      icon={Code}
      isVisible={resolveVisibility(forceVisible, data.displaySettings?.path)}
      onToggle={resolveVisibilityToggle(forceVisible, () => toggleVisibility('path'))}
    >
      <div className="space-y-2">
        {!hasMultiplePaths ? (
          <ConfigInput
            value={data.ingressPaths?.[0]?.path ?? data.ingressPath ?? ''}
            onChange={(e: any) => performUpdate(createSingleIngressPathPatch(data, e.target.value))}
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
          onClick={onOpenPathsSettings}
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
    </ConfigSection>
  );
};

const collectDuplicateIssues = (data: any): string[] => {
  if (!Array.isArray(data.ingressPaths)) return [];
  return Array.from(getDuplicateIngressPaths(data.ingressPaths)).map(
    (path) => `Duplicate path: ${path}`
  );
};

const collectPathRuleIssues = (data: any, availableServiceNames: string[]): string[] => {
  const issues: string[] = [];
  if (Array.isArray(data.ingressPaths)) {
    data.ingressPaths.forEach((rule: any) => {
      const errors = getIngressPathRowErrors(rule, availableServiceNames);
      const label = rule.path || '/';
      if (errors.path) issues.push(`${label}: ${errors.path}`);
      if (errors.port) issues.push(`${label}: ${errors.port}`);
      if (errors.service) issues.push(`${label}: ${errors.service}`);
    });
    return issues;
  }
  if (data.backendServiceName && !availableServiceNames.includes(data.backendServiceName)) {
    issues.push('Backend: service is not available in this namespace.');
  }
  if (data.servicePort !== undefined && getIngressPortError(data.servicePort)) {
    issues.push(`Backend: ${getIngressPortError(data.servicePort)}`);
  }
  return issues;
};

const collectEnvironmentIssues = (
  data: any,
  isCloud: boolean,
  access: IngressLocalAccess
): string[] => {
  const issues: string[] = [];
  if (!isValidRfc1123Host(access.host)) {
    issues.push('Host must be a valid RFC 1123 domain.');
  }
  if (isCloud && !access.usesTls) {
    const hasTlsSecret = Boolean(String(data.ingressTlsSecretName || '').trim());
    issues.push(
      hasTlsSecret
        ? 'Cloud mode excludes TLS from YAML; HTTPS is disabled.'
        : 'Cloud mode has no TLS Secret; HTTPS is disabled.'
    );
  }
  if (!isCloud && !access.hasController) {
    issues.push('Local access needs a connected NodePort or LoadBalancer Service.');
  }
  return issues;
};

/** Compact pre-deploy checklist shown at the bottom of Ingress Settings. */
export const IngressValidationSummary = ({ selectedNode }: { readonly selectedNode: any }) => {
  const { data, isCloud, localAccess, nodes } = useIngressState(selectedNode);
  const { availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const issues = [
    ...collectDuplicateIssues(data),
    ...collectPathRuleIssues(data, availableServiceNames),
    ...collectEnvironmentIssues(data, isCloud, localAccess),
  ];

  return (
    <div
      data-testid="ingress-validation-summary"
      className={cn(
        'rounded-lg border px-3 py-2 text-[10px]',
        issues.length > 0
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
      )}
    >
      <div className="flex items-center gap-1.5 font-semibold">
        {issues.length > 0 ? <AlertTriangle size={12} /> : <Check size={12} />}
        <span>
          {issues.length > 0
            ? `${issues.length} item(s) to review before deploying`
            : 'Ingress configuration looks valid'}
        </span>
      </div>
      {issues.length > 0 && (
        <ul className="mt-1 space-y-0.5 list-disc list-inside">
          {issues.map((issue, index) => (
            <li key={`ingress-issue-${issue.slice(0, 16)}-${index}`}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
