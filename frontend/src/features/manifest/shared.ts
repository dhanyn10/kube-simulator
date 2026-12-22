/**
 * Shared primitives and Kubernetes manifest helpers used by the modular generator.
 * These helpers stay deterministic and operate only on plain node, edge, and map data.
 *
 * This module is the stable entrypoint; implementations live in cohesive sibling
 * modules grouped by concern.
 */

export * from './sharedPrimitives';
export * from './sharedGraph';
export * from './sharedEnv';
export * from './sharedStorage';
export * from './sharedWorkload';
export * from './sharedSelectors';
