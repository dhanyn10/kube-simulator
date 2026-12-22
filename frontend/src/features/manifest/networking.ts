/**
 * Service and Ingress manifest builders for the client-side Kubernetes exporter.
 * The functions resolve selectors, ports, namespaces, and ingress backends from graph data.
 *
 * This module is the stable entrypoint; implementations live in cohesive sibling
 * modules grouped by concern.
 */

export * from './serviceTargetHelpers';
export * from './serviceManifestBuilder';
export * from './ingressHelpers';
export * from './ingressManifestBuilder';
