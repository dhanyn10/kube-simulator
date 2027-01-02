import { describe, it, expect } from 'vitest';
import { resolveServiceCardPorts } from '@/lib/serviceTargetPortResolver';

describe('resolveServiceCardPorts', () => {
  it('normalizes an invalid port and defaults targetPort to the service port', () => {
    expect(resolveServiceCardPorts('svc-1', { port: 'not-a-port' }, [], [])).toEqual({
      port: 80,
      targetPort: 80,
    });
    expect(resolveServiceCardPorts('svc-1', { port: 8080 }, [], [])).toEqual({
      port: 8080,
      targetPort: 8080,
    });
  });

  it('honors an explicit valid targetPort', () => {
    expect(resolveServiceCardPorts('svc-1', { port: 80, targetPort: 9090 }, [], [])).toEqual({
      port: 80,
      targetPort: 9090,
    });
  });

  it('derives targetPort from a connected workload port', () => {
    const nodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'api', port: 3000 } }];
    const edges = [{ source: 'svc-1', target: 'dep-1' }];

    expect(resolveServiceCardPorts('svc-1', { port: 80, selector: 'api' }, nodes, edges)).toEqual({
      port: 80,
      targetPort: 3000,
    });
  });

  it('derives targetPort from a child pod port when the workload has no port', () => {
    const nodes = [
      { id: 'dep-1', type: 'Deployment', data: { label: 'api' } },
      { id: 'pod-1', type: 'Pod', parentId: 'dep-1', data: { port: 4000 } },
    ];
    const edges = [{ source: 'svc-1', target: 'dep-1' }];

    expect(resolveServiceCardPorts('svc-1', { port: 80, selector: 'api' }, nodes, edges)).toEqual({
      port: 80,
      targetPort: 4000,
    });
  });

  it('falls back to the service port when the workload port equals it', () => {
    const nodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'api', port: 8080 } }];
    const edges = [{ source: 'svc-1', target: 'dep-1' }];

    expect(resolveServiceCardPorts('svc-1', { port: 8080, selector: 'api' }, nodes, edges)).toEqual({
      port: 8080,
      targetPort: 8080,
    });
  });

  it('falls back to the service port when targetPort is excluded from YAML', () => {
    expect(
      resolveServiceCardPorts(
        'svc-1',
        { port: 8080, targetPort: 9090, yamlSettings: { targetPort: false } },
        [],
        []
      )
    ).toEqual({ port: 8080, targetPort: 8080 });
  });
});
