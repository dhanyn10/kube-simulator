import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDeleteKeyHandler } from '@/hooks/useDeleteKeyHandler';
import { useFlowStore } from '@/store';

describe('useDeleteKeyHandler', () => {
  it('ignores Delete when there is no active element and no delete target', () => {
    const removeNodes = vi.fn();
    useFlowStore.setState({
      nodes: [],
      configuringNodeId: null,
      deleteNodes: removeNodes,
    });

    const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'activeElement');
    Object.defineProperty(document, 'activeElement', { value: null, configurable: true });

    try {
      renderHook(() => useDeleteKeyHandler());

      const event = new KeyboardEvent('keydown', { key: 'Delete', cancelable: true });
      act(() => {
        globalThis.dispatchEvent(event);
      });

      expect(event.defaultPrevented).toBe(false);
      expect(removeNodes).not.toHaveBeenCalled();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(document, 'activeElement', originalDescriptor);
      } else {
        delete (document as any).activeElement;
      }
    }
  });
});
