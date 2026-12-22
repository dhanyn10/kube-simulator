import { Info } from 'lucide-react';
import {
  isLocalhostHost,
  isValidRfc1123Host,
  normalizeIngressPath,
} from '@/lib/utils';
import type { IngressLocalAccess } from './localAccess';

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

export const IngressAccessHints = ({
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
