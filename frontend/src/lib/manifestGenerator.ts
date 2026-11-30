/**
 * Public facade for client-side Kubernetes manifest generation.
 * Consumers import from this module while the implementation stays split under `lib/manifest/`.
 */

﻿export type { K8sManifest } from './manifest/types';
export { sanitizeConfigKey } from './manifest/shared';
export { isStatefulSetVolumeClaimTemplate } from './manifest/resources';
export { generateYamlClientSide } from './manifest/assemble';
