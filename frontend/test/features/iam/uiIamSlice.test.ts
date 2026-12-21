import { describe, it, expect, beforeEach } from 'vitest';
import { useFlowStore } from '@/store';

describe('uiIamSlice setClusterWorkerCount', () => {
  beforeEach(() => {
    useFlowStore.setState({ clusterWorkerCount: 3 });
  });

  it('falls back to one worker when the rounded count is zero', () => {
    useFlowStore.getState().setClusterWorkerCount(0);

    expect(useFlowStore.getState().clusterWorkerCount).toBe(1);
  });
});
