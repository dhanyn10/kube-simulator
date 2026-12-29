import { describe, it, expect } from 'vitest';
import { createPodSpec } from '@/features/manifest/sharedWorkload';

describe('sharedWorkload', () => {
  it('falls back to the main container name when the workload label is missing', () => {
    const spec = createPodSpec({ label: '' }, [], new Map(), new Map(), new Map());

    expect(spec.containers[0].name).toBe('main');
  });
});
