import { describe, it, expect } from 'vitest';
import { createPodSpec } from '@/features/manifest/sharedWorkload';

describe('sharedWorkload', () => {
  it('falls back to the main container name when the workload label is missing', () => {
    const spec = createPodSpec({ label: '' }, [], new Map(), new Map(), new Map());

    expect(spec.containers[0].name).toBe('main');
  });

  it('collects env from ConfigMap and Secret edges in either direction', () => {
    const cm = {
      id: 'cm-1',
      type: 'ConfigMap',
      data: { label: 'app-cm', configData: [{ key: 'CM_KEY', value: 'v' }] },
    };
    const secret = {
      id: 'sec-1',
      type: 'Secret',
      data: { label: 'app-sec', secretData: [{ key: 'SEC_KEY', value: 's' }] },
    };
    const nodeMap = new Map<string, any>([
      [cm.id, cm],
      [secret.id, secret],
    ]);

    const outgoingFromWorkload = new Map([
      ['dep-1', [{ id: 'e1', source: 'dep-1', target: 'cm-1' }]],
      ['dep-2', [{ id: 'e2', source: 'dep-2', target: 'sec-1' }]],
    ]);
    const spec = createPodSpec({ label: 'web' }, ['dep-1', 'dep-2'], new Map(), outgoingFromWorkload, nodeMap);
    expect(spec.containers[0].env).toEqual([
      { name: 'CM_KEY', valueFrom: { configMapKeyRef: { name: 'app-cm', key: 'CM_KEY' } } },
      { name: 'SEC_KEY', valueFrom: { secretKeyRef: { name: 'app-sec', key: 'SEC_KEY' } } },
    ]);

    const incomingToWorkload = new Map([
      ['dep-3', [
        { id: 'e3', source: 'cm-1', target: 'dep-3' },
        { id: 'e4', source: 'sec-1', target: 'dep-3' },
      ]],
    ]);
    const reverseSpec = createPodSpec({ label: 'web' }, ['dep-3'], incomingToWorkload, new Map(), nodeMap);
    expect(reverseSpec.containers[0].env).toHaveLength(2);
  });
});
