import { useState, useMemo, useEffect } from 'react';
import { Node } from '@xyflow/react';
import { TERMINAL_LOGGABLE_TYPES } from '@/constants/terminal';

export interface UseTerminalLogsOptions {
  terminalActiveTab: 'activity' | 'logs';
  terminalSelectedResourceId: string | null;
  setTerminalSelectedResourceId: (id: string | null) => void;
  nodes: Node[];
  activityLogs: string[];
  terminalLogs: Record<string, string[]>;
  searchQuery: string;
  pageSize: number;
}

/**
 * Resolves the Tailwind classes for a terminal stream tab button.
 *
 * The active tab gets a blue border and bold text (white on dark mode,
 * near-black on light mode); inactive tabs use a transparent border with a muted
 * text colour and a hover highlight appropriate to the colour mode.
 *
 * @param tabName - The tab this class set is for.
 * @param activeTab - The currently active tab.
 * @param colorMode - Current theme mode used to pick text colours.
 * @returns Space-separated Tailwind class names.
 */
export const getTabClass = (
  tabName: 'activity' | 'logs',
  activeTab: 'activity' | 'logs',
  colorMode: 'dark' | 'light'
): string => {
  if (activeTab === tabName) {
    return `border-blue-500 font-black ${colorMode === 'dark' ? 'text-white' : 'text-slate-900'}`;
  }
  return colorMode === 'dark' ? 'border-transparent text-slate-500 hover:text-slate-300' : 'border-transparent text-slate-400 hover:text-slate-600';
};

/**
 * React hook that derives the terminal's visible log lines and pagination state.
 *
 * Selects the activity stream or the selected resource's logs, applies the
 * search filter, and paginates only in the `logs` tab. Side effects: reconciles
 * the selected resource against the current loggable set (falling back to the
 * first loggable resource, or `null` when none remain), and resets the page to 1
 * whenever the tab, selected resource or search query changes.
 *
 * @param options - Stream data and controls (see `UseTerminalLogsOptions`).
 * @returns An object with `currentPage`, `setCurrentPage`, `loggableResources`,
 *   `activeLogs`, `filteredLogs`, `totalPages` and `paginatedLogs`.
 */
export const useTerminalLogs = ({
  terminalActiveTab,
  terminalSelectedResourceId,
  setTerminalSelectedResourceId,
  nodes,
  activityLogs,
  terminalLogs,
  searchQuery,
  pageSize,
}: UseTerminalLogsOptions) => {
  const [currentPage, setCurrentPage] = useState(1);

  // Filter workloads that can produce logs
  const loggableResources = useMemo(() => {
    return nodes.filter(n => TERMINAL_LOGGABLE_TYPES.has(n.type));
  }, [nodes]);

  const selectedResourceIsValid = useMemo(
    () => terminalSelectedResourceId !== null
      && loggableResources.some((node) => node.id === terminalSelectedResourceId),
    [loggableResources, terminalSelectedResourceId]
  );

  // Keep the selection in sync: pick the first loggable resource when nothing
  // (valid) is selected, and clear it when no loggable resources remain.
  useEffect(() => {
    if (selectedResourceIsValid) return;
    const fallbackId = loggableResources[0]?.id ?? null;
    if (fallbackId !== terminalSelectedResourceId) {
      setTerminalSelectedResourceId(fallbackId);
    }
  }, [selectedResourceIsValid, loggableResources, terminalSelectedResourceId, setTerminalSelectedResourceId]);

  // Reset page when tab, resource, or query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [terminalActiveTab, terminalSelectedResourceId, searchQuery]);

  const activeLogs = useMemo(() => {
    if (terminalActiveTab === 'activity') {
      return activityLogs;
    }
    if (terminalSelectedResourceId) {
      return terminalLogs[terminalSelectedResourceId] || [];
    }
    return [];
  }, [terminalActiveTab, terminalSelectedResourceId, activityLogs, terminalLogs]);

  const normalizedLogs = useMemo(
    () => activeLogs.map((line) => line.toLowerCase()),
    [activeLogs]
  );

  const filteredLogs = useMemo(() => {
    if (!searchQuery) return activeLogs;
    const q = searchQuery.toLowerCase();
    return activeLogs.filter((_, index) => normalizedLogs[index].includes(q));
  }, [activeLogs, normalizedLogs, searchQuery]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  }, [filteredLogs, pageSize]);

  const paginatedLogs = useMemo(() => {
    if (terminalActiveTab !== 'logs') return filteredLogs;
    const startIndex = (currentPage - 1) * pageSize;
    return filteredLogs.slice(startIndex, startIndex + pageSize);
  }, [filteredLogs, currentPage, terminalActiveTab, pageSize]);

  return {
    currentPage,
    setCurrentPage,
    loggableResources,
    activeLogs,
    filteredLogs,
    totalPages,
    paginatedLogs,
  };
};
