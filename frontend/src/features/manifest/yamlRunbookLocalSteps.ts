/**
 * Local port-forward, ingress URL, and browser-test runbook steps.
 */

import { isLocalhostHost } from '@/lib/utils';
import { namespaceFlag } from './yamlManifestModel';
import type { IngressRoute, LocalTestPort } from './yamlManifestModel';
import { WINDOWS_HOSTS_PATH } from './yamlRunbookModel';
import type { YamlRunbookStep } from './yamlRunbookModel';

interface LocalTestTarget {
  readonly item: LocalTestPort;
  readonly localPort: number;
  readonly isIngress: boolean;
}

const getAppLocalPort = (port: number): number => (port === 80 ? 8080 : port);

const assignLocalPort = (port: number, isIngress: boolean, used: Set<number>): number => {
  let candidate = isIngress ? 80 : getAppLocalPort(port);
  while (used.has(candidate)) {
    candidate += 1;
  }
  used.add(candidate);
  return candidate;
};

/** Port-forward keeps the local port, so the Ingress URL must include it. */
const buildIngressUrl = (route: IngressRoute, localPort: number): string =>
  `http://${route.host}:${localPort}${route.path}`;

/**
 * An Ingress only matches when the Host header matches its rule. With the
 * default `localhost` host the forwarded URL already matches; custom hosts
 * still need a hosts-file entry.
 */
const buildIngressTargetNotes = (
  target: LocalTestTarget,
  routes: IngressRoute[]
): string[] => {
  if (routes.length === 0) {
    return [
      `Service ${target.item.serviceName} targets the Ingress controller, but no Ingress host was found in this YAML. Use the app Service for a direct browser test.`,
    ];
  }

  return routes.map((route) => {
    const url = buildIngressUrl(route, target.localPort);
    if (isLocalhostHost(route.host)) {
      return `Open ${url}: the Host header is localhost, so the Ingress rule matches without a hosts-file entry.`;
    }
    const dns = `Point DNS for ${route.host} to the Ingress LoadBalancer (see "kubectl get ingress"), or add "127.0.0.1 ${route.host}" to your hosts file for a local test (Windows: ${WINDOWS_HOSTS_PATH}, macOS/Linux: /etc/hosts)`;
    const tls = route.tlsSecretName
      ? ` Ensure TLS Secret ${route.tlsSecretName} exists in the same namespace.`
      : '';
    return `${dns}, then open ${url}.${tls}`;
  });
};

const buildServiceRoutingNotes = (appTargets: LocalTestTarget[]): string[] => {
  const notes: string[] = [];
  appTargets.forEach((target) => {
    const { serviceName, port, nodePort, serviceType } = target.item;
    if (serviceType === 'LoadBalancer') {
      notes.push(
        `Service ${serviceName} is a LoadBalancer: Docker Desktop binds port ${port} directly to http://localhost:${port}. You can open it without port-forward (or run the port-forward fallback command if port ${port} is occupied).`
      );
    } else if (serviceType === 'NodePort') {
      if (nodePort) {
        notes.push(
          `Service ${serviceName} is a NodePort: Docker Desktop exposes port ${nodePort} directly on localhost. You can open http://localhost:${nodePort} directly without port-forward.`
        );
      } else {
        notes.push(
          `Service ${serviceName} is a NodePort without an explicit nodePort. Docker Desktop assigns a dynamic port (30000-32767). Run "kubectl get svc ${serviceName}" to find the port, or use the port-forward command below.`
        );
      }
    }
  });
  return notes;
};

const collectAppUrls = (appTargets: LocalTestTarget[]): string[] => {
  const urls: string[] = [];
  const addUrl = (url: string) => {
    if (!urls.includes(url)) urls.push(url);
  };

  appTargets.forEach((target) => {
    const { port, nodePort, serviceType } = target.item;
    if (serviceType === 'LoadBalancer') {
      addUrl(`http://localhost:${port}`);
      if (target.localPort !== port) {
        addUrl(`http://localhost:${target.localPort}`);
      }
    } else if (serviceType === 'NodePort') {
      if (nodePort) {
        addUrl(`http://localhost:${nodePort}`);
      }
      addUrl(`http://localhost:${target.localPort}`);
    } else {
      addUrl(`http://localhost:${target.localPort}`);
    }
  });

  return urls;
};

export const buildPortForwardStep = (
  ports: LocalTestPort[],
  ingressServiceNames: string[],
  ingressRoutes: IngressRoute[],
  nonHttpImages: string[]
): YamlRunbookStep | null => {
  if (ports.length === 0) return null;

  const usedPorts = new Set<number>();
  const ingressServices = new Set(ingressServiceNames);
  const targets: LocalTestTarget[] = ports.map((item) => {
    const isIngress = ingressServices.has(item.serviceName);
    return { item, isIngress, localPort: assignLocalPort(item.port, isIngress, usedPorts) };
  });

  const commands = targets.map(({ item, localPort }) => ({
    command: `kubectl port-forward svc/${item.serviceName} ${localPort}:${item.port}${namespaceFlag(item.namespace)}`,
  }));

  const appTargets = targets.filter((target) => !target.isIngress);
  const ingressTargets = targets.filter((target) => target.isIngress);
  const urls = collectAppUrls(appTargets);
  const notes: string[] = [];

  buildServiceRoutingNotes(appTargets).forEach((note) => {
    if (!notes.includes(note)) notes.push(note);
  });

  ingressTargets.forEach((target) => {
    buildIngressTargetNotes(target, ingressRoutes).forEach((note) => {
      if (!notes.includes(note)) notes.push(note);
    });
  });

  const ingressLocalPort = ingressTargets[0]?.localPort;
  if (urls.length === 0 && ingressLocalPort !== undefined) {
    ingressRoutes.forEach((route) => {
      const url = buildIngressUrl(route, ingressLocalPort);
      if (!urls.includes(url)) urls.push(url);
    });
  }

  nonHttpImages.forEach((image) => {
    const note = `The image ${image} is not an HTTP server. Port-forward still opens the port, but a browser may show a blank page or connection error. Use nginx/httpd for a page, or a matching client (for example psql) for a database.`;
    if (!notes.includes(note)) notes.push(note);
  });

  const hasDirectRouting = appTargets.some(
    (t) => t.item.serviceType === 'LoadBalancer' || t.item.serviceType === 'NodePort'
  );
  const ingressNeedsHostsEntry = ingressRoutes.some((route) => !isLocalhostHost(route.host));
  const ingressHint = ingressNeedsHostsEntry
    ? 'the Ingress link needs the DNS or hosts-file note.'
    : 'the Ingress host resolves locally.';

  const description = hasDirectRouting
    ? 'Docker Desktop natively routes LoadBalancer and NodePort services to localhost without port-forward. For ClusterIP services (or as fallback), keep the command running in its own terminal. Stop with Ctrl+C.'
    : `Keep each command running in its own terminal. The number before the colon is the local port; if it is busy, change it (for example 8081:80). Stop with Ctrl+C. Use the links below for a direct test; ${ingressHint}`;

  return {
    id: 'port-forward',
    title: 'Open the app in your browser',
    description,
    commands,
    urls,
    notes: notes.length > 0 ? notes : undefined,
    stage: 'deploy',
  };
};
