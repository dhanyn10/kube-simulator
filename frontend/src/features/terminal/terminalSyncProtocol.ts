/**
 * Wire protocol and state (de)serialization for detached terminal window sync.
 */

import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import type { CommandHistoryEntry } from '@/types';
import { sanitizeForBroadcast } from '@/features/layout/useSidebarSync';
import { executeTerminalCommandFromStore } from './commands/commandHistoryRecord';

/** BroadcastChannel name used to synchronize the detached terminal window. */
export const TERMINAL_CHANNEL_NAME = 'terminal-sync-channel';

/** Coalesces frequent store updates into one state broadcast. */
export const TERMINAL_SYNC_DEBOUNCE_MS = 120;

/** Serializable terminal state shared with the detached window. */
export interface TerminalSyncState {
  colorMode?: 'dark' | 'light';
  terminalActiveTab?: 'activity' | 'logs';
  terminalSelectedResourceId?: string | null;
  terminalLogs?: Record<string, string[]>;
  activityLogs?: string[];
  terminalCommandHistory?: CommandHistoryEntry[];
  isSimulating?: boolean;
  nodes?: any[];
  isAdminAuthenticated?: boolean;
  isAwaitingAdminPassword?: boolean;
  adminLoginAttempts?: number;
}

/** Message exchanged between the main window and the detached terminal. */
export interface TerminalSyncMessage {
  type:
    | 'SYNC_TERMINAL_STATE'
    | 'TERMINAL_STATE_UPDATE'
    | 'TERMINAL_COMMAND'
    | 'TERMINAL_CLEAR'
    | 'ATTACH_TERMINAL';
  state?: TerminalSyncState;
  command?: string;
}

type StoreState = ReturnType<typeof useFlowStore.getState>;
type BackendGateway = ReturnType<typeof getBackendGateway>;

const captureTerminalState = (store: StoreState): TerminalSyncState => ({
  colorMode: store.colorMode,
  terminalActiveTab: store.terminalActiveTab,
  terminalSelectedResourceId: store.terminalSelectedResourceId,
  terminalLogs: sanitizeForBroadcast(store.terminalLogs),
  activityLogs: sanitizeForBroadcast(store.activityLogs),
  terminalCommandHistory: sanitizeForBroadcast(store.terminalCommandHistory),
  isSimulating: store.isSimulating,
  nodes: sanitizeForBroadcast(store.nodes),
  isAdminAuthenticated: store.isAdminAuthenticated,
  isAwaitingAdminPassword: store.isAwaitingAdminPassword,
  adminLoginAttempts: store.adminLoginAttempts,
});

const sendStateToWindow = (channel: BroadcastChannel, store: StoreState): void => {
  channel.postMessage({
    type: 'TERMINAL_STATE_UPDATE',
    state: captureTerminalState(store),
  });
};

/** Applies a partial state update received from the main window to the store. */
export const applyTerminalState = (state: TerminalSyncState): void => {
  const updates: Record<string, any> = {};
  if (state.colorMode) updates.colorMode = state.colorMode;
  if (state.terminalActiveTab) updates.terminalActiveTab = state.terminalActiveTab;
  if (state.terminalSelectedResourceId !== undefined) {
    updates.terminalSelectedResourceId = state.terminalSelectedResourceId;
  }
  if (state.terminalLogs !== undefined) updates.terminalLogs = state.terminalLogs;
  if (state.activityLogs !== undefined) updates.activityLogs = state.activityLogs;
  if (state.terminalCommandHistory !== undefined) updates.terminalCommandHistory = state.terminalCommandHistory;
  if (state.isSimulating !== undefined) updates.isSimulating = state.isSimulating;
  if (state.nodes !== undefined) updates.nodes = state.nodes;
  if (state.isAdminAuthenticated !== undefined) updates.isAdminAuthenticated = state.isAdminAuthenticated;
  if (state.isAwaitingAdminPassword !== undefined) {
    updates.isAwaitingAdminPassword = state.isAwaitingAdminPassword;
  }
  if (state.adminLoginAttempts !== undefined) updates.adminLoginAttempts = state.adminLoginAttempts;
  if (Object.keys(updates).length > 0) {
    useFlowStore.setState(updates);
  }
};

/** Re-attaches the terminal panel to the main window and closes the detached window. */
export const attachTerminalToMainWindow = (gw: BackendGateway): void => {
  const store = useFlowStore.getState();
  store.setTerminalDetached(false);
  store.setTerminalOpen(true);
  void gw.closeTerminalWindow().catch(() => {});
};

/** Handles a message received by the main window from the detached terminal. */
export const handleMainWindowMessage = (
  msg: TerminalSyncMessage,
  channel: BroadcastChannel,
  gw: BackendGateway
): void => {
  const store = useFlowStore.getState();
  if (msg.type === 'SYNC_TERMINAL_STATE') {
    sendStateToWindow(channel, store);
  } else if (msg.type === 'TERMINAL_COMMAND' && msg.command) {
    executeTerminalCommandFromStore(msg.command);
  } else if (msg.type === 'TERMINAL_CLEAR') {
    store.clearTerminalLogs();
  } else if (msg.type === 'ATTACH_TERMINAL') {
    attachTerminalToMainWindow(gw);
  }
};

/** Store fields synchronized from the main window to the detached terminal window. */
export const SYNC_FIELDS = [
  'colorMode',
  'terminalActiveTab',
  'terminalSelectedResourceId',
  'terminalLogs',
  'activityLogs',
  'terminalCommandHistory',
  'isSimulating',
  'isAdminAuthenticated',
  'isAwaitingAdminPassword',
  'adminLoginAttempts',
] as const;

export type SyncField = (typeof SYNC_FIELDS)[number] | 'nodes';

export const ALL_SYNC_FIELDS: readonly SyncField[] = [...SYNC_FIELDS, 'nodes'];

/**
 * Builds a partial sync payload containing only the requested fields whose
 * serialized content differs from the last broadcast value.
 */
export const capturePartialState = (
  store: StoreState,
  fields: Iterable<SyncField>,
  lastSerialized: Map<SyncField, string>
): { state: TerminalSyncState; serializedEntries: [SyncField, string][] } | null => {
  const partial: Record<string, unknown> = {};
  const serializedEntries: [SyncField, string][] = [];

  for (const field of fields) {
    const raw = field === 'nodes' ? store.nodes : store[field];
    const sanitized = sanitizeForBroadcast(raw);
    const serialized = JSON.stringify(sanitized);
    if (lastSerialized.get(field) === serialized) continue;
    partial[field] = sanitized;
    serializedEntries.push([field, serialized]);
  }

  if (serializedEntries.length === 0) return null;
  return { state: partial as TerminalSyncState, serializedEntries };
};
