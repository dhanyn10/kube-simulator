import { useCallback } from 'react';
import { useFlowStore } from '@/store';
import { generateLogFilename, exportLogFile } from '../log/logFormatting';

/** Returns a handler that exports the currently active terminal logs to a client-side file download. */
export const useTerminalExport = () => useCallback(() => {
  const state = useFlowStore.getState();
  const activeTab = state.terminalActiveTab;
  const selectedNode = state.nodes.find(n => n.id === state.terminalSelectedResourceId);
  const resourceLabel = selectedNode ? ((selectedNode.data?.label as string) || selectedNode.id) : undefined;
  const filename = generateLogFilename(state.currentProject?.name, activeTab, resourceLabel);
  let logsToExport: string[];
  if (activeTab === 'activity') {
    logsToExport = state.activityLogs;
  } else if (state.terminalSelectedResourceId) {
    logsToExport = state.terminalLogs[state.terminalSelectedResourceId] || [];
  } else {
    logsToExport = [];
  }
  exportLogFile(logsToExport, filename);
}, []);
