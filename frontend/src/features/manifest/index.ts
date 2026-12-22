/**
 * Manifest feature — public API.
 *
 * Client-side Kubernetes manifest generation: assemble the active canvas into
 * multi-document YAML, plus the shared/config/secret/PVC/HPA/VPA/RBAC builders.
 * Consumers import from `@/features/manifest`.
 */


export { sanitizeConfigKey } from './shared';
export { isStatefulSetVolumeClaimTemplate } from './resources';
export { generateYamlClientSide } from './assemble';
export { YamlModal } from './YamlModal';
import { generateYamlClientSide } from './assemble';
/** Canvas export helper: async wrapper around {@link generateYamlClientSide}. */
export const generateCanvasYaml = (nodes: unknown[], edges: unknown[]): Promise<string> =>
  Promise.resolve(generateYamlClientSide(nodes, edges));
