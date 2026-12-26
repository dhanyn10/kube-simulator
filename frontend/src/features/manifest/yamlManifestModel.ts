/**
 * Manifest document types, YAML parsing, and resource collection helpers.
 */

import yaml from 'js-yaml';

export interface ManifestLabelSelector {
  readonly [key: string]: string;
}

interface ManifestPort {
  readonly port?: number;
  readonly targetPort?: number | string;
  readonly nodePort?: number;
}

interface ManifestContainer {
  readonly image?: string;
  readonly ports?: Array<{ readonly containerPort?: number }>;
}

export interface ManifestDocument {
  readonly apiVersion?: string;
  readonly kind?: string;
  readonly metadata?: {
    readonly name?: string;
    readonly namespace?: string;
    readonly labels?: ManifestLabelSelector;
  };
  readonly rules?: Array<{
    readonly apiGroups?: string[];
    readonly resources?: string[];
    readonly verbs?: string[];
  }>;
  readonly roleRef?: {
    readonly apiGroup?: string;
    readonly kind?: string;
    readonly name?: string;
  };
  readonly subjects?: Array<{
    readonly kind?: string;
    readonly name?: string;
    readonly namespace?: string;
  }>;
  readonly spec?: {
    readonly ingressClassName?: string;
    readonly storageClassName?: string;
    readonly type?: string;
    readonly selector?: ManifestLabelSelector;
    readonly ports?: ManifestPort[];
    readonly replicas?: number;
    readonly maxReplicas?: number;
    readonly scaleTargetRef?: {
      readonly apiVersion?: string;
      readonly kind?: string;
      readonly name?: string;
    };
    readonly targetRef?: {
      readonly apiVersion?: string;
      readonly kind?: string;
      readonly name?: string;
    };
    readonly template?: {
      readonly metadata?: { readonly labels?: ManifestLabelSelector };
      readonly spec?: { readonly containers?: ManifestContainer[] };
    };
    readonly rules?: Array<{
      readonly host?: string;
      readonly http?: {
        readonly paths?: Array<{
          readonly path?: string;
          readonly backend?: { readonly service?: { readonly name?: string } };
        }>;
      };
    }>;
    readonly containers?: ManifestContainer[];
    readonly tls?: Array<{ readonly secretName?: string; readonly hosts?: string[] }>;
    readonly volumeClaimTemplates?: Array<{
      readonly spec?: { readonly storageClassName?: string };
    }>;
  };
}

export interface LocalTestPort {
  readonly serviceName: string;
  readonly namespace?: string;
  readonly port: number;
  readonly nodePort?: number;
  readonly serviceType?: 'ClusterIP' | 'NodePort' | 'LoadBalancer';
}

export interface IngressRoute {
  readonly host: string;
  readonly path: string;
  readonly tlsSecretName?: string;
}

export interface LocalTestReadiness {
  readonly warnings: string[];
  readonly ports: LocalTestPort[];
  readonly ingressServiceNames: string[];
  readonly ingressRoutes: IngressRoute[];
  readonly nonHttpImages: string[];
}

const SYSTEM_NAMESPACES = new Set([
  'default',
  'kube-system',
  'kube-public',
  'kube-node-lease',
]);

export const WORKLOAD_KINDS = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

export const parseDocuments = (yamlContent: string): ManifestDocument[] => {
  if (!yamlContent.trim()) return [];
  try {
    return yaml
      .loadAll(yamlContent)
      .filter((doc): doc is ManifestDocument => Boolean(doc) && typeof doc === 'object');
  } catch {
    return [];
  }
};

const addIfPresent = (target: Set<string>, value: unknown) => {
  if (typeof value === 'string' && value.trim()) {
    target.add(value.trim());
  }
};

export const collectNamespaces = (documents: ManifestDocument[]): string[] => {
  const namespaces = new Set<string>();
  documents.forEach((doc) => {
    addIfPresent(namespaces, doc.metadata?.namespace);
    if (doc.kind === 'Namespace') {
      addIfPresent(namespaces, doc.metadata?.name);
    }
  });
  return Array.from(namespaces)
    .filter((namespace) => !SYSTEM_NAMESPACES.has(namespace))
    .sort((firstValue, secondValue) => firstValue.localeCompare(secondValue));
};

export const collectIngressClasses = (documents: ManifestDocument[]): string[] => {
  const classes = new Set<string>();
  documents.forEach((doc) => {
    if (doc.kind !== 'Ingress') return;
    classes.add(doc.spec?.ingressClassName || 'nginx');
  });
  return Array.from(classes).sort((firstValue, secondValue) => firstValue.localeCompare(secondValue));
};

const NON_HTTP_IMAGE_BASES = new Set([
  'golang',
  'python',
  'postgres',
  'mysql',
  'mariadb',
  'redis',
  'busybox',
  'alpine',
]);

export const collectNonHttpImages = (documents: ManifestDocument[]): string[] => {
  const images = new Set<string>();
  documents.forEach((doc) => {
    const containers = getContainers(doc) || [];
    containers.forEach((container) => {
      const image = container.image;
      if (!image) return;
      const base = image.split('/').pop()?.split(':')[0] || '';
      if (NON_HTTP_IMAGE_BASES.has(base)) images.add(image);
    });
  });
  return Array.from(images).sort((firstValue, secondValue) => firstValue.localeCompare(secondValue));
};

export const collectIngressRoutes = (documents: ManifestDocument[]): IngressRoute[] => {
  const routes = new Map<string, IngressRoute>();
  documents.forEach((doc) => {
    if (doc.kind !== 'Ingress') return;
    const tlsSecretName = doc.spec?.tls?.[0]?.secretName as string | undefined;
    (doc.spec?.rules || []).forEach((rule) => {
      if (!rule.host) return;
      const paths = rule.http?.paths || [{ path: '/' }];
      paths.forEach((item) => {
        const path = item.path || '/';
        routes.set(`${rule.host}${path}`, { host: rule.host as string, path, tlsSecretName });
      });
    });
  });
  return Array.from(routes.values());
};

export const collectStorageClasses = (documents: ManifestDocument[]): string[] => {
  const storageClasses = new Set<string>();
  documents.forEach((doc) => {
    if (doc.kind === 'PVC' || doc.kind === 'PersistentVolumeClaim') {
      addIfPresent(storageClasses, doc.spec?.storageClassName);
    }
    if (doc.kind === 'StatefulSet' && Array.isArray(doc.spec?.volumeClaimTemplates)) {
      doc.spec.volumeClaimTemplates.forEach((template) => {
        addIfPresent(storageClasses, template.spec?.storageClassName);
      });
    }
  });
  return Array.from(storageClasses).sort((firstValue, secondValue) => firstValue.localeCompare(secondValue));
};

export const namespaceFlag = (namespace?: string): string =>
  namespace && namespace !== 'default' ? ` -n ${namespace}` : '';

export const getContainers = (doc: ManifestDocument): ManifestContainer[] | undefined =>
  doc.kind === 'Pod' ? doc.spec?.containers : doc.spec?.template?.spec?.containers;
