/** Terminal tabs, logs, and panel visibility state for the flow store. */

import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import { getBackendGateway } from '@/gateway';
import { deduplicateOrAppendLogLine } from '@/store/handlers/uiHelpers';
import { resetSyntheticLogThrottle } from '@/features/logging/logThrottle';
import type { UiSlice } from './uiSliceTypes';

type Picked = Pick<UiSlice,
  'isTerminalOpen'|'isTerminalDetached'|'setTerminalDetached'|
  'terminalActiveTab'|'terminalSelectedResourceId'|'terminalLogs'|'activityLogs'|
  'terminalCommandHistory'|'addTerminalCommandHistoryEntry'|'setLatestTerminalCommandStatus'|
  'hoveredAutocompletePodName'|'quickConnectTargetNodeId'|
  'setTerminalOpen'|'setTerminalActiveTab'|'setTerminalSelectedResourceId'|
  'setHoveredAutocompletePodName'|'setQuickConnectTargetNodeId'|
  'addTerminalLog'|'addActivityLog'|'clearTerminalLogs'|
  'terminalShowAuth'|'setTerminalShowAuth'|
  'terminalShowFilterLogs'|'setTerminalShowFilterLogs'|
  'terminalShowExportLogs'|'setTerminalShowExportLogs'
>;

/** Creates terminal tabs, logs, and panel visibility state. */
export const createUiTerminalSlice: StateCreator<FlowState, [], [], Picked> = (set, get) => ({
  isTerminalOpen: false, isTerminalDetached: false,
  terminalActiveTab: 'activity', terminalSelectedResourceId: null,
  terminalLogs: {}, activityLogs: [], terminalCommandHistory: [],
  hoveredAutocompletePodName: null, quickConnectTargetNodeId: null,
  setTerminalOpen: (open) => set({ isTerminalOpen: open }),
  setTerminalDetached: (detached) => set({ isTerminalDetached: detached }),
  setTerminalActiveTab: (tab) => set({ terminalActiveTab: tab }),
  setTerminalSelectedResourceId: (id) => set({ terminalSelectedResourceId: id }),
  setHoveredAutocompletePodName: (name) => set({ hoveredAutocompletePodName: name }),
  setQuickConnectTargetNodeId: (id) => set({ quickConnectTargetNodeId: id }),
  addTerminalLog: (resourceId, line) => {
    // Every per-resource log line is also persisted to the backend audit trail;
    // the in-memory copy below stays compact (deduplicated and capped) for the UI.
    getBackendGateway()
      .writeLogFields('terminal', 'info', line, {
        id: crypto.randomUUID(),
        actor: get().activeIdentity,
        resourceId,
      })
      .catch(() => {});
    set((state) => {
      const logs = state.terminalLogs[resourceId] || [];
      return { terminalLogs: { ...state.terminalLogs, [resourceId]: deduplicateOrAppendLogLine(logs, line).slice(-200) } };
    });
  },
  addActivityLog: (line) => {
    getBackendGateway()
      .writeLogFields('history', 'info', line, {
        id: crypto.randomUUID(),
        actor: get().activeIdentity,
      })
      .catch(() => {});
    set((state) => ({ activityLogs: deduplicateOrAppendLogLine(state.activityLogs, line).slice(-200) }));
  },
  clearTerminalLogs: () => {
    resetSyntheticLogThrottle();
    set({ terminalLogs: {}, activityLogs: [] });
  },
  addTerminalCommandHistoryEntry: (entry) => set((state) => ({
    terminalCommandHistory: [...state.terminalCommandHistory, entry].slice(-200),
  })),
  setLatestTerminalCommandStatus: (status) => set((state) => {
    const entries = state.terminalCommandHistory;
    const latest = entries.at(-1);
    if (!latest) return {};
    return {
      terminalCommandHistory: [...entries.slice(0, -1), { ...latest, status }],
    };
  }),
  terminalShowAuth: true, setTerminalShowAuth: (show) => set({ terminalShowAuth: show }),
  terminalShowFilterLogs: true, setTerminalShowFilterLogs: (show) => set({ terminalShowFilterLogs: show }),
  terminalShowExportLogs: true, setTerminalShowExportLogs: (show) => set({ terminalShowExportLogs: show }),
});
