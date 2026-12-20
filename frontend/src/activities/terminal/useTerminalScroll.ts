import { useState, useRef, useCallback, useEffect } from 'react';

/** Minimum interval between live autoscrolls to coalesce rapid log bursts. */
const LIVE_SCROLL_THROTTLE_MS = 80;

/** Time after a programmatic scroll during which scroll events are treated as ours. */
const PROGRAMMATIC_SCROLL_RESET_MS = 150;

/**
 * React hook that manages autoscroll behaviour for the terminal output area.
 *
 * Exposes refs for the scrollable content and end sentinel, tracks whether
 * autoscroll is enabled, and provides handlers for the autoscroll toggle and the
 * scroll event. New output scrolls instantly to the bottom (throttled and coalesced
 * so rapid bursts do not restart smooth animations) while the terminal is open,
 * autoscroll is enabled, and either the activity tab is active or the last logs
 * page is shown. Manual scrolling away from the bottom disables autoscroll;
 * programmatic scrolls are flagged so they don't trigger that. Pending timers are
 * cleared on unmount.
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
  const liveScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLiveScrollAtRef = useRef(0);

  const performScroll = useCallback((): boolean => {
    const el = contentAreaRef.current;
    if (!el || typeof el.scrollTo !== 'function') return false;
    isProgrammaticScrollRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
    if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      isProgrammaticScrollRef.current = false;
    }, PROGRAMMATIC_SCROLL_RESET_MS);
    return true;
  }, []);

  const requestLiveScroll = useCallback(() => {
    const now = Date.now();
    const elapsed = now - lastLiveScrollAtRef.current;
    if (elapsed >= LIVE_SCROLL_THROTTLE_MS) {
      if (liveScrollTimerRef.current !== null) {
        clearTimeout(liveScrollTimerRef.current);
        liveScrollTimerRef.current = null;
      }
      if (performScroll()) lastLiveScrollAtRef.current = now;
      return;
    }
    if (liveScrollTimerRef.current !== null) return;
    liveScrollTimerRef.current = setTimeout(() => {
      liveScrollTimerRef.current = null;
      if (performScroll()) lastLiveScrollAtRef.current = Date.now();
    }, LIVE_SCROLL_THROTTLE_MS - elapsed);
  }, [performScroll]);

  const handleToggleAutoscroll = useCallback((checked: boolean) => {
    setIsAutoscroll(checked);
    if (checked && performScroll()) {
      lastLiveScrollAtRef.current = Date.now();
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

  const lastLogLine = filteredLogs.length > 0 ? filteredLogs[filteredLogs.length - 1] : '';
  const logsVersion = `${filteredLogs.length}:${lastLogLine}`;

  useEffect(() => {
    if (isTerminalOpen && isAutoscroll) {
      if (terminalActiveTab === 'activity' || currentPage === totalPages) {
        requestLiveScroll();
      }
    }
  }, [isTerminalOpen, isAutoscroll, logsVersion, terminalActiveTab, currentPage, totalPages, requestLiveScroll]);

  useEffect(() => () => {
    if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    if (liveScrollTimerRef.current !== null) clearTimeout(liveScrollTimerRef.current);
  }, []);

  return {
    contentAreaRef,
    terminalEndRef,
    isAutoscroll,
    handleToggleAutoscroll,
    handleScroll,
  };
};
