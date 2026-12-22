/**
 * Manifest feature — public API.
 *
 * Client-side Kubernetes manifest generation: assemble the active canvas into
 * multi-document YAML, plus the shared/config/secret/PVC/HPA/VPA/RBAC builders.
 * Consumers import from `@/features/manifest`.
 */

export type { K8sManifest } from './types';
export { sanitizeConfigKey } from './shared';
export { isStatefulSetVolumeClaimTemplate } from './resources';
export { generateYamlClientSide } from './assemble';
export type {
  YamlRunbookCommand,
  YamlRunbookStep,
  YamlStage,
} from './yamlRunbookModel';
export { analyzeLocalTestReadiness } from './yamlReadinessWarnings';
export { getLocalPodCeiling } from './yamlReadinessPolicy';
export { buildYamlRunbook, getStepsByStage } from './yamlRunbookBuilder';
export * from './yamlSearchHelpers';
export * from './YamlModal';
export * from './YamlRunbook';
export * from './YamlSearchBar';
import { generateYamlClientSide } from './assemble';

/** Canvas export helper: async wrapper around {@link generateYamlClientSide}. */
export const generateCanvasYaml = (nodes: unknown[], edges: unknown[]): Promise<string> =>
  Promise.resolve(generateYamlClientSide(nodes, edges));
