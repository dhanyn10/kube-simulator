import { useEffect, useRef } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { getAutocompleteNodesSignature } from './autocomplete/suggestions';
import {
  TERMINAL_CHANNEL_NAME,
  TERMINAL_SYNC_DEBOUNCE_MS,
  SYNC_FIELDS,
  ALL_SYNC_FIELDS,
  applyTerminalState,
  attachTerminalToMainWindow,
  handleMainWindowMessage,
  capturePartialState,
} from './terminalSyncProtocol';
import type {
  TerminalSyncMessage,
  SyncField,
} from './terminalSyncProtocol';

type StoreState = ReturnType<typeof useFlowStore.getState>;

/** Broadcast actions exposed by {@link useTerminalSync}. */
export type TerminalSyncActions = {
  broadcastTerminalCommand: (command: string) => void;
  broadcastTerminalClear: () => void;
  broadcastAttachTerminal: () => void;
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
