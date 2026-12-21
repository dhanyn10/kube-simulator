import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFlowStore } from '@/store/useFlowStore';
import { logger } from '@/features/logging/logger';

describe('useFlowStore log consumer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards scoped logger entries to the store addLog action', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog').mockImplementation(() => {});

    logger.withScope('TestScope').info('hello scoped');

    expect(addLog).toHaveBeenCalledWith('info', 'hello scoped', 'TestScope');
  });

  it('forwards unscoped logger entries to the store addLog action', () => {
    const addLog = vi.spyOn(useFlowStore.getState(), 'addLog').mockImplementation(() => {});

    logger.info('hello plain');

    expect(addLog).toHaveBeenCalledWith('info', 'hello plain');
  });
});
