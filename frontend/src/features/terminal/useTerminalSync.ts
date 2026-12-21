import { useEffect, useRef } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import type { CommandHistoryEntry } from '@/types';
import { sanitizeForBroadcast } from '@/features/layout/useSidebarSync';
import { executeTerminalCommandFromStore } from './commands/commandHistoryRecord';
import { getAutocompleteNodesSignature } from './autocomplete/suggestions';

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

/** Broadcast actions exposed by {@link useTerminalSync}. */
export type TerminalSyncActions = {
  broadcastTerminalCommand: (command: string) => void;
  broadcastTerminalClear: () => void;
  broadcastAttachTerminal: () => void;
};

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

const applyTerminalState = (state: TerminalSyncState): void => {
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

const attachTerminalToMainWindow = (gw: BackendGateway): void => {
  const store = useFlowStore.getState();
  store.setTerminalDetached(false);
  store.setTerminalOpen(true);
  void gw.closeTerminalWindow().catch(() => {});
};

const handleMainWindowMessage = (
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
const SYNC_FIELDS = [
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

type SyncField = (typeof SYNC_FIELDS)[number] | 'nodes';

const ALL_SYNC_FIELDS: readonly SyncField[] = [...SYNC_FIELDS, 'nodes'];

/**
 * Builds a partial sync payload containing only the requested fields whose
 * serialized content differs from the last broadcast value.
 */
const capturePartialState = (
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

/**
 * Hook that synchronizes the terminal panel with its detached native window.
 * The main window owns command execution and broadcasts the resulting logs back.
 */
export const useTerminalSync = () => {
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof globalThis === 'undefined') return;

    const channel = new BroadcastChannel(TERMINAL_CHANNEL_NAME);
    channelRef.current = channel;
    const gw = getBackendGateway();
    const mode = new URLSearchParams(globalThis.location?.search || '').get('mode');
    const isDetachedTerminal = mode === 'terminal';

    let broadcastTimer: ReturnType<typeof setTimeout> | null = null;
    const lastSerialized = new Map<SyncField, string>();
    const pendingFields = new Set<SyncField>();
    const initialStore = useFlowStore.getState();
    let lastNodesSignature: string | null = initialStore.isTerminalDetached
      ? getAutocompleteNodesSignature(initialStore.nodes)
      : null;

    const flushPendingFields = () => {
      if (pendingFields.size === 0) return;
      const store = useFlowStore.getState();
      if (!store.isTerminalDetached) {
        pendingFields.clear();
        return;
      }
      const result = capturePartialState(store, pendingFields, lastSerialized);
      pendingFields.clear();
      if (!result) return;
      for (const [field, serialized] of result.serializedEntries) {
        lastSerialized.set(field, serialized);
      }
      channel.postMessage({ type: 'TERMINAL_STATE_UPDATE', state: result.state });
    };

    const scheduleBroadcast = () => {
      if (broadcastTimer !== null) clearTimeout(broadcastTimer);
      broadcastTimer = setTimeout(() => {
        broadcastTimer = null;
        if (!useFlowStore.getState().isTerminalDetached) return;
        flushPendingFields();
      }, TERMINAL_SYNC_DEBOUNCE_MS);
    };

    const handleStoreChange = (state: StoreState, prevState?: StoreState) => {
      if (!state.isTerminalDetached) return;

      if (!prevState?.isTerminalDetached) {
        lastSerialized.clear();
        lastNodesSignature = getAutocompleteNodesSignature(state.nodes);
        for (const field of ALL_SYNC_FIELDS) pendingFields.add(field);
        scheduleBroadcast();
        return;
      }

      let hasChanges = false;
      for (const field of SYNC_FIELDS) {
        if (state[field] !== prevState[field]) {
          pendingFields.add(field);
          hasChanges = true;
        }
      }

      if (state.nodes !== prevState.nodes) {
        const nextSignature = getAutocompleteNodesSignature(state.nodes);
        if (lastNodesSignature === null || nextSignature !== lastNodesSignature) {
          pendingFields.add('nodes');
          hasChanges = true;
        }
        lastNodesSignature = nextSignature;
      }

      if (hasChanges) scheduleBroadcast();
    };

    if (isDetachedTerminal) {
      channel.postMessage({ type: 'SYNC_TERMINAL_STATE' });
    }

    channel.onmessage = (event: MessageEvent<TerminalSyncMessage>) => {
      const msg = event.data;
      if (!msg?.type) return;
      if (isDetachedTerminal) {
        if (msg.type === 'TERMINAL_STATE_UPDATE' && msg.state) applyTerminalState(msg.state);
      } else {
        handleMainWindowMessage(msg, channel, gw);
      }
    };

    const unsubStore = isDetachedTerminal
      ? () => {}
      : useFlowStore.subscribe(handleStoreChange);

    const unsubClosed = gw.onEvent('terminal-detached-closed', () => {
      useFlowStore.getState().setTerminalDetached(false);
    });
    const unsubOpened = gw.onEvent('terminal-detached-open', () => {
      const store = useFlowStore.getState();
      store.setTerminalDetached(true);
      store.setTerminalOpen(true);
    });
    const unsubAttach = gw.onEvent('terminal-attach-request', () => {
      if (!isDetachedTerminal) attachTerminalToMainWindow(gw);
    });

    return () => {
      if (broadcastTimer !== null) clearTimeout(broadcastTimer);
      channel.close();
      unsubStore();
      unsubClosed();
      unsubOpened();
      unsubAttach();
    };
  }, []);

  /** Sends a typed command to the main window for execution. */
  const broadcastTerminalCommand = (command: string): void => {
    channelRef.current?.postMessage({ type: 'TERMINAL_COMMAND', command });
  };

  /** Asks the main window to clear terminal logs. */
  const broadcastTerminalClear = (): void => {
    channelRef.current?.postMessage({ type: 'TERMINAL_CLEAR' });
  };

  /** Asks the main window to re-attach the terminal panel. */
  const broadcastAttachTerminal = (): void => {
    channelRef.current?.postMessage({ type: 'ATTACH_TERMINAL' });
  };

  return { broadcastTerminalCommand, broadcastTerminalClear, broadcastAttachTerminal };
};
