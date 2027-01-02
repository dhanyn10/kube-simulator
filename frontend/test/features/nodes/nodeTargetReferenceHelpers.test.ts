import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import { reconcileRenamedTargetReferences } from '@/features/nodes/nodeTargetReferenceHelpers';

describe('nodeTargetReferenceHelpers', () => {
  it('renames Ingress backend and path service references when a Service is renamed', () => {
    const service = {
      id: 'svc-1',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'old-svc' },
    } as Node;
    const ingress = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'ing',
        backendServiceName: 'old-svc',
        servicePort: 80,
        ingressPaths: [
          { id: 'p1', path: '/', serviceName: 'old-svc', servicePort: 80 },
          { id: 'p2', path: '/other', serviceName: 'other-svc', servicePort: 90 },
        ],
      },
    } as Node;

    const result = reconcileRenamedTargetReferences('old-svc', 'new-svc', 'svc-1', [service, ingress], []);
    const updatedIngress = result.find((node) => node.id === 'ing-1')!;
    expect(updatedIngress.data.backendServiceName).toBe('new-svc');
    expect((updatedIngress.data.ingressPaths as any[])[0].serviceName).toBe('new-svc');
    expect((updatedIngress.data.ingressPaths as any[])[1].serviceName).toBe('other-svc');
  });

  it('still invalidates Ingress Service references when a non-Service node is renamed', () => {
    const deployment = {
      id: 'dep-1',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'old-label' },
    } as Node;
    const ingress = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'ing',
        backendServiceName: 'old-label',
        ingressPaths: [{ id: 'p1', path: '/', serviceName: 'old-label', servicePort: 80 }],
      },
    } as Node;

    const result = reconcileRenamedTargetReferences('old-label', 'new-label', 'dep-1', [deployment, ingress], []);
    const updatedIngress = result.find((node) => node.id === 'ing-1')!;
    expect(updatedIngress.data.backendServiceName).toBe('');
    expect((updatedIngress.data.ingressPaths as any[])[0].serviceName).toBe('');
  });
});
