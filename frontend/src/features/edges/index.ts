/**
 * Edges feature — public API.
 *
 * `CustomEdge` is a default export, so it must be re-exported by name; a bare
 * `export *` would drop it.
 */
export * from './edgeHelpers';
export * from './useCustomEdge';
export { default as CustomEdge } from './CustomEdge';
