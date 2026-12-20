/**
 * Resource types that can produce log output in the terminal Logs tab.
 *
 * Shared by the terminal resource selector and the log simulation tick so the
 * dropdown always lists exactly the resources that actually receive logs.
 */
export const TERMINAL_LOGGABLE_TYPES = new Set([
  'Pod',
  'Deployment',
  'StatefulSet',
  'ReplicaSet',
  'Service',
]);
