/**
 * Local test readiness diagnostics for parsed Kubernetes manifests.
 */

import {
  WORKLOAD_KINDS,
  collectIngressRoutes,
  collectNonHttpImages,
  getContainers,
  namespaceFlag,
} from './yamlManifestModel';
import type {
  LocalTestPort,
  LocalTestReadiness,
  ManifestDocument,
  ManifestLabelSelector,
} from './yamlManifestModel';
import {
  addCapacityWarnings,
  buildRbacWarnings,
} from './yamlReadinessPolicy';

const getPodLabels = (doc: ManifestDocument): ManifestLabelSelector | undefined =>
  doc.kind === 'Pod' ? doc.metadata?.labels : doc.spec?.template?.metadata?.labels;

const matchesSelector = (
  labels: ManifestLabelSelector | undefined,
  selector: ManifestLabelSelector
): boolean => Object.entries(selector).every(([key, value]) => labels?.[key] === value);

const isIngressControllerSelector = (selector: ManifestLabelSelector | undefined): boolean =>
  selector?.['app.kubernetes.io/name'] === 'ingress-nginx';

const resolveServiceType = (type?: string): 'ClusterIP' | 'NodePort' | 'LoadBalancer' => {
  if (type === 'LoadBalancer' || type === 'NodePort') return type;
  return 'ClusterIP';
};

const buildServiceWarnings = (
  services: ManifestDocument[],
  workloads: ManifestDocument[],
  ports: LocalTestPort[],
  ingressServiceNames: string[],
  warnings: string[]
) => {
  services.forEach((service) => {
    const name = service.metadata?.name || 'unnamed-service';
    const flag = namespaceFlag(service.metadata?.namespace);
    const servicePorts = service.spec?.ports || [];
    const serviceType = resolveServiceType(service.spec?.type);

    servicePorts.forEach((item) => {
      if (typeof item.port === 'number' && item.port > 0) {
        ports.push({
          serviceName: name,
          namespace: service.metadata?.namespace,
          port: item.port,
          nodePort: typeof item.nodePort === 'number' && item.nodePort > 0 ? item.nodePort : undefined,
          serviceType,
        });
      }
    });

    if (servicePorts.length === 0) {
      warnings.push(
        `Service ${name} has no port. Set the port on the Service card, otherwise port-forward cannot reach your app.`
      );
    }

    const selector = service.spec?.selector;
    if (!selector || Object.keys(selector).length === 0) {
      warnings.push(
        `Service ${name} has no selector. Check the "selector" toggle on the Service card and connect the Service to a Pod/Deployment. Without a selector there are no endpoints to forward to.`
      );
      return;
    }

    if (isIngressControllerSelector(selector)) {
      ingressServiceNames.push(name);
      return;
    }

    if (!workloads.some((workload) => matchesSelector(getPodLabels(workload), selector))) {
      warnings.push(
        `Service ${name} selector does not match any workload in this YAML. Connect the Service card to a Pod/Deployment card (or fix its selector) before testing at localhost. Diagnostic: kubectl get endpoints ${name}${flag}.`
      );
    }
  });
};

const buildWorkloadWarnings = (workloads: ManifestDocument[], warnings: string[]) => {
  workloads.forEach((workload) => {
    const kind = workload.kind || 'Workload';
    const name = workload.metadata?.name || 'unnamed-workload';
    const containers = getContainers(workload) || [];

    if (containers.length === 0 || containers.some((container) => !container.image)) {
      warnings.push(
        `${kind} ${name} has no container image. Set the image on that card, otherwise the pod cannot start and there is nothing to open in the browser.`
      );
    }
    if (workload.spec?.replicas === 0) {
      warnings.push(
        `${kind} ${name} has replicas: 0. Set replicas to at least 1 to get a running pod for browser testing.`
      );
    }
  });
};

const checkIngressPaths = (
  paths: Array<{ readonly path?: string; readonly backend?: { readonly service?: { readonly name?: string } } }>,
  serviceNames: Set<string>,
  ingressName: string,
  warnings: string[]
): boolean => {
  let hasBackend = false;
  for (const p of paths) {
    const backendName = p.backend?.service?.name;
    if (backendName) {
      hasBackend = true;
      if (!serviceNames.has(backendName)) {
        warnings.push(
          `Ingress ${ingressName} references Service "${backendName}", but no Service with that name exists in this YAML. Connect the Ingress card to a valid Service card.`
        );
      }
    }
  }
  return hasBackend;
};

const buildIngressWarnings = (
  documents: ManifestDocument[],
  services: ManifestDocument[],
  warnings: string[]
) => {
  const ingresses = documents.filter((doc) => doc.kind === 'Ingress');
  if (ingresses.length === 0) return;

  const serviceNames = new Set(
    services
      .map((s) => s.metadata?.name)
      .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
  );

  for (const ingress of ingresses) {
    const name = ingress.metadata?.name || 'unnamed-ingress';
    const rules = ingress.spec?.rules || [];
    if (rules.length === 0) {
      warnings.push(`Ingress ${name} has no routing rules defined. Connect it to a Service card.`);
      continue;
    }
    const paths = rules.flatMap((r) => r.http?.paths || []);
    const hasBackend = checkIngressPaths(paths, serviceNames, name, warnings);
    if (!hasBackend) {
      warnings.push(
        `Ingress ${name} has no backend Service configured. Connect the Ingress card to a Service card to direct traffic.`
      );
    }
  }
};

const buildHpaWarnings = (
  documents: ManifestDocument[],
  workloads: ManifestDocument[],
  warnings: string[]
) => {
  const hpas = documents.filter((doc) => doc.kind === 'HorizontalPodAutoscaler');
  if (hpas.length === 0) return;

  const workloadNames = new Set(
    workloads
      .map((w) => w.metadata?.name)
      .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
  );

  for (const hpa of hpas) {
    const name = hpa.metadata?.name || 'unnamed-hpa';
    const targetName = hpa.spec?.scaleTargetRef?.name;
    if (!targetName) {
      warnings.push(
        `HPA ${name} has no scale target workload configured. Connect the HPA card to a Deployment or StatefulSet card.`
      );
    } else if (!workloadNames.has(targetName)) {
      warnings.push(
        `HPA ${name} targets workload "${targetName}", but no workload with that name exists in this YAML. Connect the HPA card to a Deployment or StatefulSet card.`
      );
    }
  }
};

const VPA_TARGET_KINDS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const buildVpaWarnings = (
  documents: ManifestDocument[],
  workloads: ManifestDocument[],
  warnings: string[]
) => {
  const vpas = documents.filter((doc) => doc.kind === 'VerticalPodAutoscaler');
  if (vpas.length === 0) return;

  const workloadNames = new Set(
    workloads
      .map((w) => w.metadata?.name)
      .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
  );

  // Workloads already horizontally autoscaled; VPA must not contend for the same metric.
  const hpaTargets = new Set(
    documents
      .filter((doc) => doc.kind === 'HorizontalPodAutoscaler')
      .map((doc) => doc.spec?.scaleTargetRef?.name)
      .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
  );

  for (const vpa of vpas) {
    const name = vpa.metadata?.name || 'unnamed-vpa';
    const targetName = vpa.spec?.targetRef?.name;
    const targetKind = vpa.spec?.targetRef?.kind;

    if (!targetName) {
      warnings.push(
        `VPA ${name} has no target workload configured. Connect the VPA card to a Deployment or StatefulSet card.`
      );
      continue;
    }
    if (!workloadNames.has(targetName)) {
      warnings.push(
        `VPA ${name} targets workload "${targetName}", but no workload with that name exists in this YAML. Connect the VPA card to a Deployment, StatefulSet, or ReplicaSet card.`
      );
      continue;
    }
    if (targetKind && !VPA_TARGET_KINDS.has(targetKind)) {
      warnings.push(
        `VPA ${name} targets a ${targetKind}, which it cannot update. Target a Deployment, StatefulSet, or ReplicaSet instead.`
      );
    }
    if (hpaTargets.has(targetName)) {
      warnings.push(
        `VPA ${name} and an HPA both target workload "${targetName}". Do not let an HPA and a VPA manage the same CPU/memory metric; remove one autoscaler or disable that metric.`
      );
    }
  }
};

/**
 * Analyzes parsed Kubernetes manifest documents to determine whether a design can
 * be tested locally, collecting browser-test warnings, exposed ports, and ingress routes.
 *
 * @param documents - Parsed multi-document manifest objects to inspect.
 * @returns An object containing `warnings` (human-readable issues such as missing
 * images, selectors, or RBAC links), `ports` (Service ports usable for port-forward),
 * `ingressServiceNames` (Services backing an Ingress controller), `ingressRoutes`
 * (host/path routes), and `nonHttpImages` (images unlikely to serve HTTP).
 * @remarks Read-only: it inspects the documents and builds diagnostics without
 * mutating them or interacting with the cluster.
 */
export const analyzeLocalTestReadiness = (documents: ManifestDocument[]): LocalTestReadiness => {
  const warnings: string[] = [];
  const ports: LocalTestPort[] = [];
  const ingressServiceNames: string[] = [];
  const ingressRoutes = collectIngressRoutes(documents);
  const nonHttpImages = collectNonHttpImages(documents);
  const workloads = documents.filter((doc) => WORKLOAD_KINDS.has(doc.kind || ''));
  const services = documents.filter((doc) => doc.kind === 'Service');

  if (services.length === 0) {
    warnings.push(
      'There is no Service card in this design. Add a Service card and connect it to a Pod/Deployment card; kubectl port-forward needs a Service to expose localhost.'
    );
  }
  if (workloads.length === 0) {
    warnings.push(
      'There is no Pod, Deployment, StatefulSet, or ReplicaSet card in this design. Add a workload card with a container image before expecting a live browser test.'
    );
  }

  buildServiceWarnings(services, workloads, ports, ingressServiceNames, warnings);
  buildWorkloadWarnings(workloads, warnings);
  buildIngressWarnings(documents, services, warnings);
  buildHpaWarnings(documents, workloads, warnings);
  buildVpaWarnings(documents, workloads, warnings);
  buildRbacWarnings(documents, warnings);
  addCapacityWarnings(documents, warnings);

  return { warnings, ports, ingressServiceNames, ingressRoutes, nonHttpImages };
};
