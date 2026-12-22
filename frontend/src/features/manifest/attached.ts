/**
 * Manifest builders for resources attached to a workload or RBAC node.
 * Attached items are embedded in canvas data rather than represented as standalone nodes.
 *
 * This module is the stable entrypoint; implementations live in cohesive sibling
 * modules grouped by concern.
 */

export * from './attachedConfigAutoscaling';
export * from './attachedRbac';
export * from './attachedKinds';
