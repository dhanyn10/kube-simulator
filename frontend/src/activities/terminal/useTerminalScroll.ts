import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * React hook that manages autoscroll behaviour for the terminal output area.
 *
 * Exposes refs for the scrollable content and end sentinel, tracks whether
 * autoscroll is enabled, and provides handlers for the autoscroll toggle and the
 * scroll event. New output scrolls smoothly to the bottom while the terminal is
 * open, autoscroll is enabled, and either the activity tab is active or the last
 * logs page is shown. Manual scrolling away from the bottom disables autoscroll;
 * programmatic scrolls are flagged so they don't trigger that. A pending scroll
 * debounce timer is cleared on unmount.
 *
 * @param isTerminalOpen - Whether the terminal panel is visible.
 * @param terminalActiveTab - Active stream tab (`activity` or `logs`).
 * @param currentPage - Current logs page (used to detect the last page).
 * @param totalPages - Total logs pages.
 * @param filteredLogs - Current filtered log lines; changes trigger autoscroll.
 * @returns An object with `contentAreaRef`, `terminalEndRef`, `isAutoscroll`,
 *   `handleToggleAutoscroll` and `handleScroll`.
 */
export const useTerminalScroll = (
  isTerminalOpen: boolean,
  terminalActiveTab: 'activity' | 'logs',
  currentPage: number,
  totalPages: number,
  filteredLogs: string[]
) => {
  const [isAutoscroll, setIsAutoscroll] = useState(true);
  const contentAreaRef = useRef<HTMLDivElement>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performScroll = useCallback((instant: boolean) => {
    const el = contentAreaRef.current;
    if (!el || typeof el.scrollTo !== 'function') return;
    isProgrammaticScrollRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: instant ? 'auto' : 'smooth' });
    if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      isProgrammaticScrollRef.current = false;
    }, instant ? 100 : 600);
  }, []);

  const handleToggleAutoscroll = useCallback((checked: boolean) => {
    setIsAutoscroll(checked);
    if (checked) {
      performScroll(true);
    }
  }, [performScroll]);

  const handleScroll = useCallback(() => {
    const el = contentAreaRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 15;
    if (isProgrammaticScrollRef.current) {
      if (isAtBottom) {
        isProgrammaticScrollRef.current = false;
      }
      return;
    }
    if (!isAtBottom && isAutoscroll) {
      setIsAutoscroll(false);
    }
  }, [isAutoscroll]);

  useEffect(() => {
    if (isTerminalOpen && isAutoscroll) {
      if (terminalActiveTab === 'activity' || currentPage === totalPages) {
        performScroll(false);
      }
    }
  }, [isTerminalOpen, isAutoscroll, filteredLogs, terminalActiveTab, currentPage, totalPages, performScroll]);

  useEffect(() => () => {
    if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
  }, []);

  return {
    contentAreaRef,
    terminalEndRef,
    isAutoscroll,
    handleToggleAutoscroll,
    handleScroll,
  };
};
