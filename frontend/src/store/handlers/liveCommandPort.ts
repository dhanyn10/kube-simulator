/**
 * Port that lets the store request a live Kube Console command without importing the
 * terminal feature layer. The terminal feature registers the real adapter at module load
 * (`@/activities/terminal/liveUpdateCommands`), keeping the dependency direction
 * `store -> port <- activities` instead of `store -> activities`.
 */

import type { LiveCommandOverrides, LiveCommandRequest } from '@/lib/liveCommands';

export type { LiveCommandOverrides, LiveCommandRequest } from '@/lib/liveCommands';

/** Port for dispatching live kubectl commands from store mutations. */
export type LiveCommandDispatcher = (cmd: string, overrides?: LiveCommandOverrides) => void;

let activeDispatcher: LiveCommandDispatcher | null = null;

/**
 * Registers the adapter that turns a live CLI command into a Kube Console execution.
 *
 * @param dispatcher - Adapter implementation, or null to unregister.
 */
export const registerLiveCommandDispatcher = (dispatcher: LiveCommandDispatcher | null): void => {
  activeDispatcher = dispatcher;
};

/**
 * Dispatches a live imperative command through the registered adapter.
 * Safe no-op when no adapter is registered (e.g. terminal feature not loaded).
 */
export const dispatchLiveCommand: LiveCommandDispatcher = (cmd, overrides) => {
  activeDispatcher?.(cmd, overrides);
};

/**
 * Dispatches a pre-built live command request.
 *
 * @param request - Command string plus optional previous values used for log accuracy.
 */
export const runLiveCommand = (request: LiveCommandRequest): void => {
  dispatchLiveCommand(request.cmd, request.overrides);
};
