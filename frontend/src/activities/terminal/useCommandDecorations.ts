import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { CommandHistoryEntry } from '@/types';
import { deriveCommandMarkers, TerminalCommandMarker } from './terminalLogUtils';

/** A command marker together with its relative position in the scrollable log area. */
export interface CommandDecoration extends TerminalCommandMarker {
  /** Percentage of the total scroll height where the command line starts. */
  topPercent: number;
}

/** Result of {@link useCommandDecorations}. */
export interface UseCommandDecorationsResult {
  /** Markers to render in the gutter and the overview ruler. */
  decorations: CommandDecoration[];
  /** Attaches a rendered log line to the decoration position tracker. */
  registerLine: (lineIndex: number, element: HTMLDivElement | null) => void;
  /** Scrolls the log area to the given command line. */
  scrollToCommand: (lineIndex: number) => void;
}

/**
 * Derives command decorations and maps them to scroll positions for the
 * activity tab. Positions are percentages of the full scroll height, so the
 * overview ruler mirrors the command distribution across the whole history.
 *
 * @param lines - Currently displayed activity log lines.
 * @param contentAreaRef - Ref of the scrollable terminal log container.
 * @param entries - Command history with recorded outcomes, used when available.
 */
export const useCommandDecorations = (
  lines: string[],
  contentAreaRef: RefObject<HTMLDivElement | null>,
  entries: CommandHistoryEntry[] = []
): UseCommandDecorationsResult => {
  const markers = useMemo(() => deriveCommandMarkers(lines, entries), [lines, entries]);
  const lineElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const [decorations, setDecorations] = useState<CommandDecoration[]>([]);

  const registerLine = useCallback((lineIndex: number, element: HTMLDivElement | null) => {
    const elements = lineElementsRef.current;
    if (element) {
      elements.set(lineIndex, element);
    } else {
      elements.delete(lineIndex);
    }
  }, []);

  useEffect(() => {
    const container = contentAreaRef.current;
    if (!container || markers.length === 0) {
      setDecorations([]);
      return;
    }

    const updatePositions = () => {
      const scrollHeight = Math.max(container.scrollHeight, 1);
      setDecorations(markers.map((marker) => {
        const element = lineElementsRef.current.get(marker.lineIndex);
        const offsetTop = element?.offsetTop ?? 0;
        const topPercent = Math.min(100, Math.max(0, (offsetTop / scrollHeight) * 100));
        return { ...marker, topPercent };
      }));
    };

    updatePositions();
    const frame = globalThis.requestAnimationFrame?.(updatePositions);
    globalThis.addEventListener?.('resize', updatePositions);

    return () => {
      if (frame !== undefined) globalThis.cancelAnimationFrame?.(frame);
      globalThis.removeEventListener?.('resize', updatePositions);
    };
  }, [markers, contentAreaRef]);

  const scrollToCommand = useCallback((lineIndex: number) => {
    const container = contentAreaRef.current;
    const element = lineElementsRef.current.get(lineIndex);
    if (!container || !element) return;
    container.scrollTo?.({ top: Math.max(0, element.offsetTop - 24), behavior: 'smooth' });
  }, [contentAreaRef]);

  return { decorations, registerLine, scrollToCommand };
};
