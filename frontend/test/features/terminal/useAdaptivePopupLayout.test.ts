import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useAdaptivePopupLayout } from '@/features/terminal/hooks/useAdaptivePopupLayout';

const createContainer = () => {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => ({
    x: 0,
    y: 700,
    top: 700,
    left: 0,
    right: 300,
    bottom: 740,
    width: 300,
    height: 40,
    toJSON: () => ({}),
  });
  return container;
};

describe('useAdaptivePopupLayout', () => {
  it('returns early when the container ref is missing', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      observe = observe;
      disconnect = disconnect;
    });

    try {
      const { unmount } = renderHook(() =>
        useAdaptivePopupLayout(true, 1, { current: null } as any, { current: null } as any)
      );
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls back to default viewport dimensions when globals are zero', () => {
    const originalWidth = Object.getOwnPropertyDescriptor(globalThis, 'innerWidth');
    const originalHeight = Object.getOwnPropertyDescriptor(globalThis, 'innerHeight');
    Object.defineProperty(globalThis, 'innerWidth', { value: 0, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'innerHeight', { value: 0, configurable: true, writable: true });
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });

    try {
      const container = createContainer();
      const { result } = renderHook(() =>
        useAdaptivePopupLayout(true, 1, { current: container }, { current: null })
      );

      expect(result.current).toEqual({ placement: 'above', width: 284 });
    } finally {
      vi.unstubAllGlobals();
      if (originalWidth) Object.defineProperty(globalThis, 'innerWidth', originalWidth);
      if (originalHeight) Object.defineProperty(globalThis, 'innerHeight', originalHeight);
    }
  });
});
