import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFlowStore } from '@/store';
import { useTerminalExport } from '@/features/terminal/hooks/useTerminalExport';

const logFormattingMocks = vi.hoisted(() => ({
  exportLogFile: vi.fn(),
  generateLogFilename: vi.fn(() => 'resource-logs.log'),
}));

vi.mock('@/features/terminal/log/logFormatting', () => ({
  exportLogFile: logFormattingMocks.exportLogFile,
  generateLogFilename: logFormattingMocks.generateLogFilename,
}));

describe('useTerminalExport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exports an empty log array when the selected resource has no logs entry', () => {
    useFlowStore.setState({
      terminalActiveTab: 'logs',
      terminalSelectedResourceId: 'pod-without-logs',
      terminalLogs: {},
      nodes: [
        { id: 'pod-without-logs', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod' } },
      ],
    });

    const { result } = renderHook(() => useTerminalExport());
    act(() => {
      result.current();
    });

    expect(logFormattingMocks.generateLogFilename).toHaveBeenCalledWith(
      undefined,
      'logs',
      'web-pod'
    );
    expect(logFormattingMocks.exportLogFile).toHaveBeenCalledWith([], 'resource-logs.log');
  });
});
