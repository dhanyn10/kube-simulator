import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCommandDecorations } from '@/activities/terminal/useCommandDecorations';

const createContainer = (): HTMLDivElement => {
  const container = document.createElement('div');
  Object.defineProperty(container, 'scrollHeight', { value: 500, configurable: true });
  return container;
};

const createLineElement = (offsetTop: number): HTMLDivElement => {
  const element = document.createElement('div');
  Object.defineProperty(element, 'offsetTop', { value: offsetTop, configurable: true });
  return element;
};

describe('useCommandDecorations', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps marker and decoration references stable for non-command log lines', () => {
    const rafQueue: FrameRequestCallback[] = [];
    let nextFrameId = 0;
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      rafQueue.push(callback);
      return ++nextFrameId;
    }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const containerRef = { current: createContainer() } as any;
    const { result, rerender } = renderHook(
      ({ lines }) => useCommandDecorations(lines, containerRef),
      { initialProps: { lines: ['$ help'] } }
    );

    result.current.registerLine(0, createLineElement(100));
    const beforeFrame = result.current.decorations;
    expect(beforeFrame).toHaveLength(1);

    act(() => {
      const frame = rafQueue.shift();
      frame?.(1);
    });

    const afterFrame = result.current.decorations;
    expect(afterFrame[0].topPercent).toBe(20);

    // Appending plain output does not add markers, so decorations keep the same reference.
    rerender({ lines: ['$ help', 'available commands'] });
    expect(result.current.decorations).toBe(afterFrame);

    // A new command line updates the markers and recomputes decorations.
    rerender({ lines: ['$ help', 'available commands', '$ kubectl get pods', 'pod/web running'] });
    expect(result.current.decorations).toHaveLength(2);
    expect(result.current.decorations[1].lineIndex).toBe(2);

    // A failed command flips the status of the latest marker.
    rerender({
      lines: [
        '$ help',
        'available commands',
        '$ kubectl get pods',
        'pod/web running',
        '$ kubectl delete pod missing',
        'Error from server (NotFound)',
      ],
    });
    const lastDecoration = result.current.decorations.at(-1);
    expect(lastDecoration?.lineIndex).toBe(4);
    expect(lastDecoration?.status).toBe('failure');
  });

  it('coalesces multiple resize events into a single animation frame', () => {
    const rafQueue: FrameRequestCallback[] = [];
    let nextFrameId = 0;
    const rafMock = vi.fn((callback: FrameRequestCallback) => {
      rafQueue.push(callback);
      return ++nextFrameId;
    });
    vi.stubGlobal('requestAnimationFrame', rafMock);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const containerRef = { current: createContainer() } as any;
    const { unmount } = renderHook(() => useCommandDecorations(['$ help'], containerRef));

    // Flush the initial post-layout animation frame.
    act(() => {
      const frame = rafQueue.shift();
      frame?.(1);
    });
    rafMock.mockClear();

    act(() => {
      globalThis.dispatchEvent(new Event('resize'));
      globalThis.dispatchEvent(new Event('resize'));
      globalThis.dispatchEvent(new Event('resize'));
    });
    expect(rafMock).toHaveBeenCalledTimes(1);

    act(() => {
      const frame = rafQueue.shift();
      frame?.(2);
    });
    expect(rafQueue).toHaveLength(0);

    unmount();
  });
});
