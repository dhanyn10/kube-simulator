import { describe, it, expect } from 'vitest';
import { determineServiceNodePort, resolveServiceCardPorts } from '@/lib/serviceTargetPortResolver';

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

describe('determineServiceNodePort', () => {
  it('accepts integer nodePorts in the Kubernetes range for externally accessible types', () => {
    expect(determineServiceNodePort({ serviceType: 'NodePort', nodePort: 30080 })).toBe(30080);
    expect(determineServiceNodePort({ serviceType: 'LoadBalancer', nodePort: '32767' })).toBe(32767);
  });

  it('rejects missing, non-integer, and out-of-range nodePort values', () => {
    expect(determineServiceNodePort({ serviceType: 'NodePort' })).toBeUndefined();
    expect(determineServiceNodePort({ serviceType: 'NodePort', nodePort: 9999 })).toBeUndefined();
    expect(determineServiceNodePort({ serviceType: 'NodePort', nodePort: 40000 })).toBeUndefined();
    expect(determineServiceNodePort({ serviceType: 'NodePort', nodePort: 30080.5 })).toBeUndefined();
  });

  it('rejects nodePorts for internal, headless, or invalid service types', () => {
    expect(determineServiceNodePort({ serviceType: 'ClusterIP', nodePort: 30080 })).toBeUndefined();
    expect(determineServiceNodePort({ serviceType: 'Headless', nodePort: 30080 })).toBeUndefined();
    expect(determineServiceNodePort({ serviceType: 'Bogus', nodePort: 30080 })).toBeUndefined();
  });

  it('rejects nodePorts excluded from the YAML manifest', () => {
    expect(
      determineServiceNodePort({ serviceType: 'NodePort', nodePort: 30080, yamlSettings: { nodePort: false } })
    ).toBeUndefined();
    expect(
      determineServiceNodePort({ serviceType: 'NodePort', nodePort: 30080, yamlSettings: { serviceType: false } })
    ).toBeUndefined();
  });
});
