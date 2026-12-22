/**
 * Orchestrates the YAML deployment runbook steps.
 */

import {
  collectIngressClasses,
  collectNamespaces,
  collectStorageClasses,
  parseDocuments,
} from './yamlManifestModel';
import { analyzeLocalTestReadiness } from './yamlReadinessWarnings';
import {
  buildBrowserWarningStep,
  buildDockerDesktopContextStep,
  buildHpaStep,
  buildIngressStep,
  buildNamespaceStep,
  buildStorageStep,
  buildVpaHelmStep,
  buildVpaStep,
  buildVerifyStep,
} from './yamlRunbookPrerequisiteSteps';
import { buildPortForwardStep } from './yamlRunbookLocalSteps';
import {
  buildCleanupStep,
  buildTeardownPrerequisitesStep,
} from './yamlRunbookCleanupSteps';
import type { YamlRunbookStep, YamlStage } from './yamlRunbookModel';

const buildSaveManifestStep = (): YamlRunbookStep => ({
  id: 'save-manifest',
  title: 'Save or download infra.yaml',
  description: 'Download infra.yaml or copy the manifest content into a file named infra.yaml in your terminal working folder.',
  commands: [],
  stage: 'manifest',
});

const buildApplyManifestStep = (): YamlRunbookStep => ({
  id: 'apply-manifest',
  title: 'Apply the manifest',
  description: 'Run this command from the same folder that contains infra.yaml. Make sure the prerequisite steps above are already completed.',
  commands: [{ command: 'kubectl apply -f infra.yaml' }],
  stage: 'deploy',
});

/**
 * Filter runbook steps by their corresponding workflow stage.
 */
export const getStepsByStage = (steps: YamlRunbookStep[], stage: YamlStage): YamlRunbookStep[] =>
  steps.filter(
    (step) =>
      step.stage === stage ||
      (stage === 'deploy' && step.stage === 'localhost') ||
      (stage === 'localhost' && step.stage === 'deploy')
  );

/**
 * Builds a step-by-step kubectl runbook from the generated multi-document YAML.
 *
 * The runbook covers saving the manifest, applying it, and verifying deployed resources.
 * Namespace creation, Metrics Server, Ingress controllers, and StorageClass checks are added
 * only when the manifest needs them. A port-forward step plus explicit warnings are added
 * so a beginner can test the design at localhost, or understand which canvas cards are missing.
 *
 * @param yamlContent - Generated Kubernetes YAML (multi-document).
 * @returns Ordered steps that can be rendered in the YAML modal.
 */
export const buildYamlRunbook = (yamlContent: string): YamlRunbookStep[] => {
  const documents = parseDocuments(yamlContent);
  if (documents.length === 0) return [];

  const namespaces = collectNamespaces(documents);
  const ingressClasses = collectIngressClasses(documents);
  const storageClasses = collectStorageClasses(documents);
  const readiness = analyzeLocalTestReadiness(documents);
  const hasHpa = documents.some((doc) => doc.kind === 'HorizontalPodAutoscaler');
  const hasVpa = documents.some((doc) => doc.kind === 'VerticalPodAutoscaler');

  const candidates: Array<YamlRunbookStep | null> = [
    buildDockerDesktopContextStep(),
    buildNamespaceStep(namespaces),
    buildHpaStep(documents),
    buildVpaStep(documents),
    buildVpaHelmStep(documents),
    ...ingressClasses.map((ingressClass) => buildIngressStep(ingressClass)),
    buildStorageStep(storageClasses),
    buildSaveManifestStep(),
    buildApplyManifestStep(),
    buildVerifyStep(documents, namespaces),
    buildBrowserWarningStep(readiness.warnings),
    buildPortForwardStep(
      readiness.ports,
      readiness.ingressServiceNames,
      readiness.ingressRoutes,
      readiness.nonHttpImages
    ),
    buildCleanupStep(),
    buildTeardownPrerequisitesStep(
      namespaces,
      ingressClasses,
      hasHpa,
      hasVpa,
      readiness.ingressRoutes
    ),
  ];

  return candidates.filter((step): step is YamlRunbookStep => step !== null);
};
