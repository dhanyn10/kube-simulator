import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logger, setLogConsumer, getLogConsumer } from '@/features/logging/logger';
import { useFlowStore } from '@/store';

describe('Frontend logger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds info logs to the store', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    logger.info('test info');
    expect(addLog).toHaveBeenCalledWith('info', 'test info');
  });

  it('adds warn logs to the store', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    logger.warn('test warn');
    expect(addLog).toHaveBeenCalledWith('warn', 'test warn');
  });

  it('adds error logs to the store', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    logger.error('test error');
    expect(addLog).toHaveBeenCalledWith('error', 'test error');
  });

  it('formats messages with arguments', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    logger.info('test', 123, { a: 1 });
    expect(addLog).toHaveBeenCalledWith('info', 'test 123 {"a":1}');
  });

  it('handles Error objects in arguments', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    const err = new Error('boom');
    logger.error('test error', err);

    const callArg = addLog.mock.calls[0][1];
    expect(callArg).toContain('test error Error: boom');
    expect(callArg).toContain('logger.test.ts');
  });

  it('handles circular objects', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    const obj: any = { a: 1 };
    obj.self = obj;
    logger.info('circular', obj);
    expect(addLog).toHaveBeenCalledWith('info', 'circular [Circular Object]');
  });

  it('supports withScope for scoped logs', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog');
    const scopedLogger = logger.withScope('Simulation');

    scopedLogger.info('Simulation tick started');
    expect(addLog).toHaveBeenCalledWith('info', 'Simulation tick started', 'Simulation');

    scopedLogger.warn('High CPU usage');
    expect(addLog).toHaveBeenCalledWith('warn', 'High CPU usage', 'Simulation');

    scopedLogger.error('Pod crashed');
    expect(addLog).toHaveBeenCalledWith('error', 'Pod crashed', 'Simulation');
  });
  it('handles gracefully when useFlowStore is not available on globalThis', () => {
    const originalStore = (globalThis as any).useFlowStore;
    try {
      delete (globalThis as any).useFlowStore;
      expect(() => {
        logger.info('no store info');
        logger.warn('no store warn');
        logger.error('no store error');
      }).not.toThrow();
    } finally {
      (globalThis as any).useFlowStore = originalStore;
    }
  });
  it('supports registering and unregistering custom log consumer', () => {
    const mockConsumer = vi.fn();
    const prevConsumer = getLogConsumer();
    try {
      setLogConsumer(mockConsumer);
      expect(getLogConsumer()).toBe(mockConsumer);

      logger.info('consumer test');
      expect(mockConsumer).toHaveBeenCalledWith('info', 'consumer test');

      logger.withScope('Custom').warn('scoped consumer test');
      expect(mockConsumer).toHaveBeenCalledWith('warn', 'scoped consumer test', 'Custom');
    } finally {
      setLogConsumer(prevConsumer);
    }
  });

  it('dispatches to globalThis.useFlowStore when activeConsumer is null', () => {
    const prevConsumer = getLogConsumer();
    const mockAddLog = vi.fn();
    const originalStore = (globalThis as any).useFlowStore;
    try {
      setLogConsumer(null);
      (globalThis as any).useFlowStore = {
        getState: () => ({
          addLog: mockAddLog,
        }),
      };

      logger.info('unscoped fallback message');
      expect(mockAddLog).toHaveBeenCalledWith('info', 'unscoped fallback message');

      logger.withScope('FallbackScope').error('scoped fallback message');
      expect(mockAddLog).toHaveBeenCalledWith('error', 'scoped fallback message', 'FallbackScope');
    } finally {
      (globalThis as any).useFlowStore = originalStore;
      setLogConsumer(prevConsumer);
    }
  });
});