import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAboutDialog } from '@/activities/modals/useAboutDialog';
import { useFlowStore } from '@/store';

describe('useAboutDialog', () => {
  beforeEach(() => {
    useFlowStore.setState({
      colorMode: 'dark',
      simulatedUpdateInfo: null,
      simulatedCurrentVersion: null,
    });
  });

  it('fetches details on open and handles clipboard copy', async () => {
    const mockWriteText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: mockWriteText,
      },
    });

    const { result } = renderHook(() => useAboutDialog({ isOpen: true }));

    expect(result.current.colorMode).toBe('dark');
    expect(result.current.appName).toBe('Kube Simulator');

    await act(async () => {
      await result.current.handleCopy();
    });

    expect(mockWriteText).toHaveBeenCalled();
    expect(result.current.copied).toBe(true);
  });

  it('uses simulated current version when provided in store', () => {
    useFlowStore.setState({
      simulatedCurrentVersion: '3.1.4',
    });

    const { result } = renderHook(() => useAboutDialog({ isOpen: false }));
    expect(result.current.displayVersion).toBe('3.1.4');
  });

  it('logs error when clipboard writeText rejects', async () => {
    const mockWriteText = vi.fn().mockRejectedValue(new Error('Clipboard blocked'));
    Object.assign(navigator, {
      clipboard: {
        writeText: mockWriteText,
      },
    });

    const { result } = renderHook(() => useAboutDialog({ isOpen: false }));
    await act(async () => {
      await result.current.handleCopy();
    });

    expect(mockWriteText).toHaveBeenCalled();
    expect(result.current.copied).toBe(false);
  });

  it('uses the version reported by the backend system info', async () => {
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({
            os: 'linux',
            arch: 'amd64',
            goVersion: 'go1.22',
            version: '9.9.9',
          }),
        },
      },
    };

    try {
      const { result } = renderHook(() => useAboutDialog({ isOpen: true }));

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(result.current.displayVersion).toBe('9.9.9');
    } finally {
      delete (globalThis as any).go;
    }
  });

  it('clears the copied flag after the timeout', async () => {
    vi.useFakeTimers();
    try {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });

      const { result } = renderHook(() => useAboutDialog({ isOpen: false }));

      await act(async () => {
        await result.current.handleCopy();
      });
      expect(result.current.copied).toBe(true);

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(result.current.copied).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
