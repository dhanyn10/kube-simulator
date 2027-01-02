import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Code, Plus, Server, Shield } from 'lucide-react';
import { createSingleIngressPathPatch, resolveIngressClusterIpServices } from './ingressPaths';
import { ConfigInput } from '@/features/ui/ConfigFieldControls';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { classNames } from '@/lib/utils';
import {
  getButtonStyles,
  getDropdownItemStyles,
  resolveVisibility,
  resolveVisibilityToggle,
  useIngressState,
  type IngressPathSectionProps,
  type IngressTlsSectionProps,
  type IngressVisibilityProps,
  type IngressYamlProps,
} from './IngressSectionShared';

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
        onClick={() => setIsOpen((prev) => !prev)}
        className={classNames(
          'w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs font-mono transition-all shadow-sm',
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer',
          colorMode === 'dark'
            ? 'bg-slate-900/90 border-slate-700 text-slate-100 hover:border-slate-600'
            : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400'
        )}
      >
        <span className={classNames('font-semibold truncate', isValid ? 'text-rose-500' : 'text-rose-400 tracking-widest')}>
          {isValid ? currentBackend : '---'}
        </span>
        <ChevronDown size={14} className={classNames('opacity-60 shrink-0', isOpen && 'rotate-180')} />
      </button>
      {isOpen && (
        <div
          className={classNames(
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
                className={classNames(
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
  const { clusterIpServices, availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;
  const backendInYaml = data.yamlSettings?.backendService !== false;
  const currentBackend = backendInYaml ? data.backendServiceName || '' : '';
  const isValid = Boolean(currentBackend && availableServiceNames.includes(currentBackend));
  const resolveServicePort = (name: string): number => {
    const matched = clusterIpServices.find(
      (candidate) => ((candidate.data?.label as string) || candidate.id) === name
    );
    return Number(matched?.data?.port) || 80;
  };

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
          const nextPort = resolveServicePort(name);
          const updatedPaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length === 1
            ? [{ ...data.ingressPaths[0], serviceName: name, servicePort: nextPort }]
            : data.ingressPaths;
          performUpdate({
            backendServiceName: name,
            servicePort: nextPort,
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
            className={classNames(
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
                className={classNames(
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
          className={classNames(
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
