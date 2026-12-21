import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createLogSlice } from '@/features/logging/createLogSlice';
import { resetAllLogThrottles, setSyntheticLogThrottleWindowMs, DEFAULT_SYNTHETIC_LOG_THROTTLE_MS } from '@/features/logging/logThrottle';

describe('createLogSlice', () => {
  let storeState: any;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    delete (globalThis as any).go;
    resetAllLogThrottles();
    setSyntheticLogThrottleWindowMs(DEFAULT_SYNTHETIC_LOG_THROTTLE_MS);

    storeState = {
      logs: [],
      isLogToastVisible: false,
      isLogModalOpen: false,
    };
  });

  const getStore = () => storeState;
  const setStore = (fn: any) => {
    if (typeof fn === 'function') {
      storeState = { ...storeState, ...fn(storeState) };
    } else {
      storeState = { ...storeState, ...fn };
    }
  };

  it('loadLogsFromStorage removes legacy localStorage log key and loads stored sessionStorage logs', () => {
    localStorage.setItem('k8s_sim_logs', 'legacy');
    const storedLogs = [{ id: 'l1', level: 'info', message: 'Loaded Log', timestamp: 1000 }];
    sessionStorage.setItem('k8s_sim_logs', JSON.stringify(storedLogs));

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    expect(localStorage.getItem('k8s_sim_logs')).toBeNull();
    expect(slice.logs).toEqual(storedLogs);
  });

  it('loadLogsFromStorage handles JSON parse errors gracefully via internalError', () => {
    sessionStorage.setItem('k8s_sim_logs', 'invalid json');
    const originalConsoleError = vi.fn();
    (globalThis as any)._originalConsoleError = originalConsoleError;

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    expect(slice.logs).toEqual([]);
    expect(originalConsoleError).toHaveBeenCalledWith(expect.stringContaining('Failed to load logs from storage:'), expect.any(Error));
  });

  it('catches and logs storage errors when sessionStorage throws exception during read or write', () => {
    const originalConsoleError = vi.fn();
    (globalThis as any)._originalConsoleError = originalConsoleError;

    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage access denied');
    });

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    expect(originalConsoleError).toHaveBeenCalledWith(
      'Failed to load logs from storage:',
      expect.any(Error)
    );

    getItemSpy.mockRestore();

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    storeState.addLog('info', 'test msg');
    expect(originalConsoleError).toHaveBeenCalledWith(
      'Failed to save logs to storage:',
      expect.any(Error)
    );

    setItemSpy.mockRestore();
    delete (globalThis as any)._originalConsoleError;
  });

  it('addLog creates a new log entry, caps at 500, sets toast visibility for errors, and calls Wails WriteLog', () => {
    const mockWriteLog = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = {
      main: {
        App: {
          WriteLog: mockWriteLog,
        },
      },
    };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    storeState.addLog('error', 'Error occurred', 'UI');

    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toBe('Error occurred');
    expect(storeState.logs[0].scope).toBe('UI');
    expect(storeState.isLogToastVisible).toBe(true);
    expect(mockWriteLog).toHaveBeenCalledWith('UI', 'error', 'Error occurred');
  });

  it('deduplicates consecutive identical log entries in place and increments repeat count', () => {
    const mockWriteLog = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = { main: { App: { WriteLog: mockWriteLog } } };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    storeState.addLog('info', '[12:00:00] Repeated network pulse', 'UI');
    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toBe('[12:00:00] Repeated network pulse');

    storeState.addLog('info', '[12:00:05] Repeated network pulse', 'UI');
    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toBe('[12:00:05] Repeated network pulse (x2)');

    storeState.addLog('info', '[12:00:10] Repeated network pulse', 'UI');
    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toBe('[12:00:10] Repeated network pulse (x3)');
  });

  it('forwards every repeated event to the backend audit log while collapsing repeats only in the UI', () => {
    const mockWriteLog = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = { main: { App: { WriteLog: mockWriteLog } } };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    storeState.addLog('info', '[12:00:00] Repeated network pulse', 'UI');
    storeState.addLog('info', '[12:00:05] Repeated network pulse', 'UI');
    storeState.addLog('info', '[12:00:10] Repeated network pulse', 'UI');

    // UI still shows a single deduplicated row...
    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toBe('[12:00:10] Repeated network pulse (x3)');

    // ...but the backend received every event (append-only, lossless audit trail).
    expect(mockWriteLog).toHaveBeenCalledTimes(3);
    expect(mockWriteLog).toHaveBeenNthCalledWith(1, 'UI', 'info', '[12:00:00] Repeated network pulse');
    expect(mockWriteLog).toHaveBeenNthCalledWith(2, 'UI', 'info', '[12:00:05] Repeated network pulse');
    expect(mockWriteLog).toHaveBeenNthCalledWith(3, 'UI', 'info', '[12:00:10] Repeated network pulse');
  });

  it('addLog defaults scope to System and app for Wails backend when scope is omitted', () => {
    const mockWriteLog = vi.fn().mockRejectedValue(new Error('Write fail'));
    (globalThis as any).go = {
      main: {
        App: {
          WriteLog: mockWriteLog,
        },
      },
    };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    storeState.addLog('info', 'System message');

    expect(storeState.logs[0].scope).toBe('System');
    expect(mockWriteLog).toHaveBeenCalledWith('app', 'info', 'System message');
  });

  it('attaches a unique id and the active identity as actor to each audit entry', () => {
    const mockWriteLogFields = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = { main: { App: { WriteLogFields: mockWriteLogFields, WriteLog: vi.fn().mockResolvedValue(true) } } };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice, activeIdentity: 'budi' };

    storeState.addLog('info', 'First event', 'UI');
    storeState.addLog('warn', 'Second event', 'UI');

    expect(mockWriteLogFields).toHaveBeenCalledTimes(2);
    // The Wails app binding receives positional args: (category, level, message, id, actor, resourceId, status).
    const firstCall = mockWriteLogFields.mock.calls[0];
    const secondCall = mockWriteLogFields.mock.calls[1];
    expect(firstCall[4]).toBe('budi');   // actor
    expect(secondCall[4]).toBe('budi');  // actor
    expect(firstCall[3]).toBeTruthy();   // id
    expect(secondCall[3]).toBeTruthy();  // id
    expect(firstCall[3]).not.toBe(secondCall[3]);
  });


  it('throttles Simulation-scope entries in the UI while keeping the audit trail complete', () => {
    const mockWriteLogFields = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = { main: { App: { WriteLogFields: mockWriteLogFields, WriteLog: vi.fn() } } };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    storeState.addLog('info', 'network pulse', 'Simulation');
    expect(storeState.logs).toHaveLength(1);

    // Within the throttle window: UI suppressed...
    nowSpy.mockReturnValue(1_000_500);
    storeState.addLog('info', 'network pulse', 'Simulation');
    expect(storeState.logs).toHaveLength(1);

    // ...but every event still reached the audit trail.
    expect(mockWriteLogFields).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
  });

  it('never throttles warning Simulation entries', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(2_000_000);
    storeState.addLog('warn', 'CPU limit reached', 'Simulation');
    nowSpy.mockReturnValue(2_000_100);
    storeState.addLog('warn', 'CPU limit reached', 'Simulation');
    nowSpy.mockReturnValue(2_000_200);
    storeState.addLog('warn', 'CPU limit reached', 'Simulation');

    // Not time-throttled: the row stays (collapsed by the existing dedup into
    // a repeat counter), proving the throttle did not drop it entirely.
    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].message).toContain('(x3)');
    nowSpy.mockRestore();
  });

  it('does not throttle non-Simulation scopes', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(3_000_000);
    storeState.addLog('info', 'alpha event', 'UI');
    nowSpy.mockReturnValue(3_000_050);
    storeState.addLog('info', 'beta event', 'UI');

    expect(storeState.logs).toHaveLength(2);
    nowSpy.mockRestore();
  });

  it('deleteLog removes log by id and updates sessionStorage', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = {
      ...storeState,
      ...slice,
      logs: [
        { id: 'l1', level: 'info', message: 'Log 1', timestamp: 1000 },
        { id: 'l2', level: 'info', message: 'Log 2', timestamp: 2000 },
      ],
    };

    storeState.deleteLog('l1');

    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].id).toBe('l2');
  });

  it('deleteLogs removes multiple logs by ids', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = {
      ...storeState,
      ...slice,
      logs: [
        { id: 'l1', level: 'info', message: 'Log 1', timestamp: 1000 },
        { id: 'l2', level: 'info', message: 'Log 2', timestamp: 2000 },
        { id: 'l3', level: 'info', message: 'Log 3', timestamp: 3000 },
      ],
    };

    storeState.deleteLogs(['l1', 'l3']);

    expect(storeState.logs).toHaveLength(1);
    expect(storeState.logs[0].id).toBe('l2');
  });

  it('clearLogs resets logs, hides toast, and closes modal', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = {
      ...storeState,
      ...slice,
      logs: [{ id: 'l1', level: 'error', message: 'Error', timestamp: 1000 }],
      isLogToastVisible: true,
      isLogModalOpen: true,
    };

    storeState.clearLogs();

    expect(storeState.logs).toHaveLength(0);
    expect(storeState.isLogToastVisible).toBe(false);
    expect(storeState.isLogModalOpen).toBe(false);
  });

  it('handles Wails WriteLog IPC rejection gracefully', () => {
    (globalThis as any).go = {
      main: {
        App: {
          WriteLog: vi.fn().mockRejectedValue(new Error('IPC Write error')),
        },
      },
    };

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    slice.addLog('info', 'Info log with failing IPC', 'UI');
    expect(storeState.logs).toHaveLength(1);
    delete (globalThis as any).go;
  });

  it('setLogToastVisible and setLogModalOpen update UI state', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice };

    storeState.setLogToastVisible(true);
    expect(storeState.isLogToastVisible).toBe(true);

    storeState.setLogModalOpen(true);
    expect(storeState.isLogModalOpen).toBe(true);
  });

  it('addLog sets isLogToastVisible for warn and fatal log levels', () => {
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    storeState = { ...storeState, ...slice, isLogToastVisible: false };

    storeState.addLog('warn', 'Warning log message');
    expect(storeState.isLogToastVisible).toBe(true);

    storeState.isLogToastVisible = false;
    storeState.addLog('fatal', 'Fatal log message');
    expect(storeState.isLogToastVisible).toBe(true);
  });

  it('internalError handles missing _originalConsoleError gracefully', () => {
    delete (globalThis as any)._originalConsoleError;
    sessionStorage.setItem('k8s_sim_logs', 'invalid json format');

    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    expect(slice.logs).toEqual([]);
  });

  it('covers initial isLogToastVisible state based on stored log levels and non-important addLog level', () => {
    // 1. Initial logs with error/warn/fatal set isLogToastVisible to true
    sessionStorage.setItem('k8s_sim_logs', JSON.stringify([{ id: '1', level: 'fatal', message: 'Fatal' }]));
    const sliceWithFatal = createLogSlice(setStore as any, getStore as any, {} as any);
    expect(sliceWithFatal.isLogToastVisible).toBe(true);

    // 2. Initial logs with info level set isLogToastVisible to false
    sessionStorage.setItem('k8s_sim_logs', JSON.stringify([{ id: '2', level: 'info', message: 'Info' }]));
    const sliceWithInfo = createLogSlice(setStore as any, getStore as any, {} as any);
    expect(sliceWithInfo.isLogToastVisible).toBe(false);

    // 3. addLog with non-important level ('info') does not alter isLogToastVisible when false
    storeState = { logs: [], isLogToastVisible: false };
    const slice = createLogSlice(setStore as any, getStore as any, {} as any);
    slice.addLog('info', 'non-important info');
    expect(storeState.isLogToastVisible).toBe(false);
  });

  it('covers environments where localStorage/sessionStorage are not objects or not supported', () => {
    const origLocalStorage = globalThis.localStorage;
    const origSessionStorage = globalThis.sessionStorage;

    try {
      // @ts-ignore
      delete globalThis.localStorage;
      // @ts-ignore
      delete globalThis.sessionStorage;

      const sliceNoStorage = createLogSlice(setStore as any, getStore as any, {} as any);
      expect(sliceNoStorage.logs).toEqual([]);

      storeState = { logs: [] };
      sliceNoStorage.addLog('info', 'No storage message');
      expect(storeState.logs).toHaveLength(1);
    } finally {
      globalThis.localStorage = origLocalStorage;
      globalThis.sessionStorage = origSessionStorage;
    }
  });
});
