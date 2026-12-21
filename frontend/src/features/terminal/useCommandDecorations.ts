import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { CommandHistoryEntry } from '@/types';
import { deriveCommandMarkers, type TerminalCommandMarker } from './log/logStyling';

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

const markersEqual = (a: TerminalCommandMarker[], b: TerminalCommandMarker[]): boolean =>
  a.length === b.length &&
  a.every((marker, index) =>
    marker.lineIndex === b[index].lineIndex && marker.status === b[index].status
  );

const decorationsEqual = (a: CommandDecoration[], b: CommandDecoration[]): boolean =>
  a.length === b.length &&
  a.every((decoration, index) =>
    decoration.lineIndex === b[index].lineIndex &&
    decoration.status === b[index].status &&
    decoration.topPercent === b[index].topPercent
  );

/**
 * Derives command decorations and maps them to scroll positions for the
 * activity tab. Positions are percentages of the full scroll height, so the
 * overview ruler mirrors the command distribution across the whole history.
 * Marker and decoration references are preserved when their content is unchanged,
 * and resize-driven remeasurement is coalesced to one animation frame.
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
  const rawMarkers = useMemo(() => deriveCommandMarkers(lines, entries), [lines, entries]);
  const stableMarkersRef = useRef<TerminalCommandMarker[]>([]);
  const markers = useMemo(() => {
    if (markersEqual(stableMarkersRef.current, rawMarkers)) {
      return stableMarkersRef.current;
    }
    stableMarkersRef.current = rawMarkers;
    return rawMarkers;
  }, [rawMarkers]);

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
      setDecorations(prev => (prev.length === 0 ? prev : []));
      return;
    }

    const updatePositions = () => {
      const scrollHeight = Math.max(container.scrollHeight, 1);
      const next = markers.map((marker) => {
        const element = lineElementsRef.current.get(marker.lineIndex);
        const offsetTop = element?.offsetTop ?? 0;
        const topPercent = Math.min(100, Math.max(0, (offsetTop / scrollHeight) * 100));
        return { ...marker, topPercent };
      });
      setDecorations(prev => (decorationsEqual(prev, next) ? prev : next));
    };

    updatePositions();
    const frame = globalThis.requestAnimationFrame?.(updatePositions);

    let resizeFrame: number | null = null;
    const handleResize = () => {
      if (resizeFrame !== null) return;
      const requestFrame = globalThis.requestAnimationFrame;
      if (!requestFrame) {
        updatePositions();
        return;
      }
      resizeFrame = requestFrame(() => {
        resizeFrame = null;
        updatePositions();
      });
    };

    globalThis.addEventListener?.('resize', handleResize);

    return () => {
      if (frame !== undefined) globalThis.cancelAnimationFrame?.(frame);
      if (resizeFrame !== null) globalThis.cancelAnimationFrame?.(resizeFrame);
      globalThis.removeEventListener?.('resize', handleResize);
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
