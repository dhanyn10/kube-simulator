/**
 * Prerequisite, verification, and readiness-warning runbook steps.
 */

import { namespaceFlag } from './yamlManifestModel';
import type { ManifestDocument } from './yamlManifestModel';
import {
  VPA_INSTALL_DIR,
  VPA_REPO_URL,
} from './yamlRunbookModel';
import type { YamlRunbookStep } from './yamlRunbookModel';

export const buildDockerDesktopContextStep = (): YamlRunbookStep => ({
  id: 'docker-desktop-context',
  title: 'Target your Docker Desktop cluster',
  description: 'Make sure your terminal commands target your local Docker Desktop Kubernetes cluster.',
  commands: [{ command: 'kubectl config use-context docker-desktop' }],
  stage: 'prerequisites',
});

export const buildNamespaceStep = (namespaces: string[]): YamlRunbookStep | null => {
  if (namespaces.length === 0) return null;
  return {
    id: 'create-namespaces',
    title: 'Create the namespaces first',
    description: `The manifest contains resources in: ${namespaces.join(', ')}. Run this before kubectl apply. The commands are safe to run again if a namespace already exists.`,
    commands: namespaces.map((namespace) => ({
      command: `kubectl create namespace ${namespace} --dry-run=client -o yaml | kubectl apply -f -`,
    })),
    requiresSetup: true,
    stage: 'prerequisites',
  };
};

export const buildHpaStep = (documents: ManifestDocument[]): YamlRunbookStep | null => {
  const hasHpa = documents.some((doc) => doc.kind === 'HorizontalPodAutoscaler');
  const hasVpa = documents.some((doc) => doc.kind === 'VerticalPodAutoscaler');
  if (!hasHpa && !hasVpa) return null;

  const notes = [
    'Docker Desktop uses self-signed Kubelet certificates. The patch adds --kubelet-insecure-tls so Metrics Server can scrape CPU and memory without TLS SAN validation errors.',
  ];
  if (hasHpa && hasVpa) {
    notes.push(
      'This design uses both HPA and VPA. Install the Metrics Server first, then the VPA controller, and never let both manage the same CPU/memory metric.'
    );
  }

  return {
    id: 'metrics-server',
    title: 'Install the Kubernetes Metrics Server',
    description:
      'Docker Desktop does not include the Metrics Server by default, and both HPA and VPA need it to read CPU/memory utilization. Without it an HPA stays at its default replica count and a VPA cannot produce recommendations. Run these commands once per cluster (the deployment is patched with --kubelet-insecure-tls to bypass Docker Desktop self-signed Kubelet certificates). Skip this step if metrics-server is already running.',
    commands: [
      {
        command:
          'kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml',
      },
      {
        command:
          `kubectl patch deployment metrics-server -n kube-system --type='json' -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'`,
      },
      {
        command:
          'kubectl rollout status deployment/metrics-server -n kube-system --timeout=120s',
      },
      { command: 'kubectl get apiservice v1beta1.metrics.k8s.io' },
      { command: 'kubectl top pods' },
    ],
    notes,
    requiresSetup: true,
    stage: 'prerequisites',
  };
};


export const buildVpaStep = (documents: ManifestDocument[]): YamlRunbookStep | null => {
  if (!documents.some((doc) => doc.kind === 'VerticalPodAutoscaler')) return null;
  return {
    id: 'vpa-controller',
    title: 'Install the Vertical Pod Autoscaler (VPA)',
    description:
      'VerticalPodAutoscaler is a CRD add-on, not part of a vanilla Kubernetes install. Run the official installer once per cluster BEFORE applying the manifest, otherwise kubectl fails with "no matches for kind VerticalPodAutoscaler".',
    requirements: [
      'A bash shell: Git Bash or WSL on Windows (vpa-up.sh is a bash script).',
      'The Metrics Server from the previous step must already be running.',
    ],
    commands: [
      { command: `git clone ${VPA_REPO_URL}` },
      { command: `cd ${VPA_INSTALL_DIR}` },
      { command: './hack/vpa-up.sh' },
      { command: 'kubectl get crd verticalpodautoscalers.autoscaling.k8s.io' },
      {
        command:
          'kubectl get deployment -n kube-system vpa-recommender vpa-updater vpa-admission-controller',
      },
    ],
    notes: [
      'vpa-up.sh installs the CRDs, RBAC, and all three controllers (recommender, updater, admission-controller) plus their webhook certificates in one go.',
      'Update mode Off only produces recommendations (inspect with kubectl describe vpa <name>); Initial/Recreate/Auto actually change pod requests once the controllers run.',
      'No bash shell? Use the Helm alternative step instead of this one.',
    ],
    requiresSetup: true,
    stage: 'prerequisites',
  };
};

export const buildVpaHelmStep = (documents: ManifestDocument[]): YamlRunbookStep | null => {
  if (!documents.some((doc) => doc.kind === 'VerticalPodAutoscaler')) return null;
  return {
    id: 'vpa-controller-helm',
    alternative: true,
    title: 'Alternative: install VPA with Helm (no bash)',
    description:
      'Use this INSTEAD of the vpa-up.sh step when you do not have a bash shell. The Helm chart also installs the CRDs, controllers, and webhook certificates.',
    requirements: [
      'Helm must be installed (check with: helm version).',
      'The Metrics Server from the previous step must already be running.',
    ],
    commands: [
      { command: 'helm repo add fairwinds-stable https://charts.fairwinds.com/stable' },
      { command: 'helm repo update' },
      { command: 'helm install vpa fairwinds-stable/vpa -n kube-system' },
      { command: 'kubectl get crd verticalpodautoscalers.autoscaling.k8s.io' },
      {
        command:
          'kubectl get deployment -n kube-system vpa-recommender vpa-updater vpa-admission-controller',
      },
    ],
    notes: [
      'Do not run both this Helm step and the vpa-up.sh step; pick one installer.',
      'Update mode Off only produces recommendations; Initial/Recreate/Auto apply changes once the controllers run.',
    ],
    requiresSetup: true,
    stage: 'prerequisites',
  };
};

export const buildIngressStep = (ingressClass: string): YamlRunbookStep => {
  if (ingressClass === 'traefik') {
    return {
      id: 'ingress-traefik',
      title: 'Install the Traefik Ingress Controller',
      description: 'Ingress resources use ingressClassName: traefik. Skip this step if Traefik is already installed.',
      commands: [
        { command: 'helm repo add traefik https://traefik.github.io/charts' },
        { command: 'helm repo update' },
        { command: 'helm install traefik traefik/traefik' },
      ],
      requiresSetup: true,
      stage: 'prerequisites',
    };
  }

  return {
    id: `ingress-${ingressClass}`,
    title: `Install the ${ingressClass} Ingress Controller`,
    description: `Ingress resources use ingressClassName: ${ingressClass}. Skip this step if the controller is already installed.`,
    commands: [
      { command: 'kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.0/deploy/static/provider/cloud/deploy.yaml' },
      { command: 'kubectl get pods -n ingress-nginx' },
    ],
    requiresSetup: true,
    stage: 'prerequisites',
  };
};

export const buildStorageStep = (storageClasses: string[]): YamlRunbookStep | null => {
  if (storageClasses.length === 0) return null;

  const nonHostpath = storageClasses.filter((sc) => sc !== 'hostpath');
  const notes: string[] = [];

  if (nonHostpath.length > 0) {
    notes.push(
      `Docker Desktop only provides the "hostpath" StorageClass by default. If ${nonHostpath.join(', ')} is not provisioned on your cluster, PVCs will remain Pending. Change storageClassName to "hostpath" on your PVC / StatefulSet cards, or create matching StorageClasses.`
    );
  } else {
    notes.push(
      'Docker Desktop provides the "hostpath" StorageClass out of the box, so PVCs will bind immediately.'
    );
  }

  return {
    id: 'storage-classes',
    title: 'Make sure the StorageClass exists',
    description: `PersistentVolumeClaims request: ${storageClasses.join(', ')}. If the StorageClass is missing, PVCs stay Pending. Install a storage provisioner or change storageClassName in the manifest.`,
    commands: [
      { command: `kubectl get storageclass ${storageClasses.join(' ')}` },
    ],
    notes,
    requiresSetup: true,
    stage: 'prerequisites',
  };
};

export const buildVerifyStep = (
  documents: ManifestDocument[],
  namespaces: string[]
): YamlRunbookStep => {
  const kinds = new Set(documents.map((doc) => doc.kind).filter(Boolean));
  const extraTypes = [
    kinds.has('Ingress') ? 'ingress' : null,
    kinds.has('HorizontalPodAutoscaler') ? 'hpa' : null,
    kinds.has('VerticalPodAutoscaler') ? 'vpa' : null,
    kinds.has('PVC') || kinds.has('PersistentVolumeClaim') ? 'pvc' : null,
  ].filter((type): type is string => type !== null);
  const suffix = extraTypes.length > 0 ? `,${extraTypes.join(',')}` : '';
  const targets = namespaces.length > 0 ? namespaces : [''];

  return {
    id: 'verify-resources',
    title: 'Verify that the resources are running',
    description: 'Wait a few seconds, then check that pods and services are created. If a pod is not Running, use kubectl describe pod <pod-name> to see the reason.',
    commands: targets.map((namespace) => ({
      command: `kubectl get all${suffix}${namespaceFlag(namespace)}`,
    })),
    stage: 'deploy',
  };
};

export const buildBrowserWarningStep = (warnings: string[]): YamlRunbookStep | null => {
  if (warnings.length === 0) return null;
  return {
    id: 'browser-test-warnings',
    title: 'The design is not ready for a browser test yet',
    description: 'Fix these gaps on the canvas, regenerate the YAML, and then repeat the deployment steps. Port-forward will not work until they are resolved.',
    commands: [],
    notes: warnings,
    tone: 'warning',
    stage: 'deploy',
  };
};
