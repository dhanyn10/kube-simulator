import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import * as terminalKeyDown from '@/features/terminal/terminalKeyDown';
import { useTerminalAutocomplete } from '@/features/terminal/hooks/useTerminalAutocomplete';

describe('useTerminalAutocomplete', () => {
  it('falls back to the first pod when selectedSubIndex is out of bounds', () => {
    const setCommandInput = vi.fn();
    const spy = vi.spyOn(terminalKeyDown, 'handleTerminalKeyDown').mockImplementation((opts) => {
      opts.setSelectedSubIndex?.(5);
    });

    try {
      const { result } = renderHook(() => useTerminalAutocomplete({
        commandInput: 'kubectl logs',
        setCommandInput,
        commandHistory: [],
        historyIndex: -1,
        setHistoryIndex: vi.fn(),
        processCommandSubmit: vi.fn(),
        nodes: [{ id: 'pod-1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod' } }],
        isAdminAuthenticated: false,
        isAwaitingAdminPassword: false,
      }));

      act(() => {
        result.current.handleKeyDown({ key: 'ArrowDown' } as any);
      });
      expect(result.current.selectedSubIndex).toBe(5);

      act(() => {
        result.current.handleSelectSuggestion({
          value: 'kubectl logs',
          label: 'kubectl logs',
          subItems: ['web-pod'],
        });
      });

      expect(setCommandInput).toHaveBeenCalledWith('kubectl logs web-pod');
    } finally {
      spy.mockRestore();
    }
  });
});
