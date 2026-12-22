/**
 * Logging feature - public API.
 *
 * Owns the application logger facade, synthetic log throttling, the log store
 * slice and simulation activity/terminal log builders. Consumers import from
 * `@/features/logging` (or the leaf module matching the symbol they need).
 */

export * from './logger';
export * from './logThrottle';
export * from './createLogSlice';
export * from './simulationLogs';
export * from './logRetentionHelpers';
export * from './useLogRetentionSettings';
