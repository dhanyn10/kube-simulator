/**
 * Cleanup and prerequisite teardown runbook steps.
 */

import type { IngressRoute } from './yamlManifestModel';
import {
  VPA_CRD_MANIFEST_URL,
  VPA_RBAC_MANIFEST_URL,
  WINDOWS_HOSTS_PATH,
} from './yamlRunbookModel';
import type { YamlRunbookCommand, YamlRunbookStep } from './yamlRunbookModel';

export const buildCleanupStep = (): YamlRunbookStep => ({
  id: 'cleanup',
  title: 'Clean up application workloads',
  description:
    'Stop running port-forward processes with Ctrl+C, then run this command to delete the resources created from infra.yaml.',
  commands: [{ command: 'kubectl delete -f infra.yaml' }],
  notes: [
    'Stop port-forward: Press Ctrl+C in any terminal running kubectl port-forward.',
    'Local manifest: Delete or archive infra.yaml in your terminal folder once cleanup is complete.',
  ],
  stage: 'cleanup',
});

export const buildTeardownPrerequisitesStep = (
  namespaces: string[],
  ingressClasses: string[],
  hasHpa: boolean,
  hasVpa: boolean,
  ingressRoutes: IngressRoute[]
): YamlRunbookStep | null => {
  const hasPrerequisites =
    namespaces.length > 0 || ingressClasses.length > 0 || hasHpa || hasVpa || ingressRoutes.length > 0;
  if (!hasPrerequisites) return null;

  const commands: YamlRunbookCommand[] = [];

  ingressClasses.forEach((ingressClass) => {
    if (ingressClass === 'traefik') {
      commands.push({ command: 'helm uninstall traefik' });
    } else {
      commands.push({
        command:
          'kubectl delete -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.0/deploy/static/provider/cloud/deploy.yaml',
      });
    }
  });

  if (hasVpa) {
    commands.push(
      { command: './hack/vpa-down.sh' },
      { command: `kubectl delete -f ${VPA_RBAC_MANIFEST_URL}` },
      { command: `kubectl delete -f ${VPA_CRD_MANIFEST_URL}` }
    );
  }

  if (hasHpa || hasVpa) {
    commands.push({
      command:
        'kubectl delete -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml',
    });
  }

  namespaces.forEach((namespace) => {
    commands.push({ command: `kubectl delete namespace ${namespace}` });
  });

  const notes: string[] = [];

  if (ingressRoutes.length > 0) {
    const hosts = Array.from(new Set(ingressRoutes.map((r) => r.host))).join(', ');
    notes.push(
      `Hosts file cleanup: Remove entries for "${hosts}" from your hosts file (Windows: ${WINDOWS_HOSTS_PATH}, macOS/Linux: /etc/hosts).`
    );
  }

  if (hasVpa) {
    notes.push(
      'VPA teardown: run ./hack/vpa-down.sh from the cloned autoscaler/vertical-pod-autoscaler folder; the kubectl delete commands are a cross-platform fallback that removes the CRD/RBAC.'
    );
  }

  notes.push(
    'Add-on retention: Ingress controllers and Metrics Server can be left installed if you plan to run more Kubernetes tests. Only run the uninstall commands above if you want to free up laptop memory.',
    'Full Docker Desktop reset: To wipe all cluster state and restore a factory-clean cluster, go to Docker Desktop Settings > Kubernetes > click "Reset Kubernetes Cluster".'
  );

  return {
    id: 'teardown-prerequisites',
    title: 'Revert cluster prerequisites & system changes (Optional)',
    description:
      'Return your Docker Desktop cluster and host system to their original state. Skip this step if you prefer keeping add-ons for future tests.',
    commands,
    notes,
    stage: 'cleanup',
  };
};
