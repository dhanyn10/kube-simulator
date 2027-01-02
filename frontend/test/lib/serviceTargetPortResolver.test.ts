import { describe, it, expect } from 'vitest';
import {
  determineServiceNodePort,
  isServiceTargetingIngress,
  resolveServiceCardDisplay,
  resolveServiceCardPorts,
  resolveServiceCardSelectorDisplay,
  resolveServiceCardType,
} from '@/lib/serviceTargetPortResolver';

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

describe('resolveServiceCardType', () => {
  it('normalizes invalid types and defaults to ClusterIP', () => {
    expect(resolveServiceCardType('svc-1', { serviceType: 'ExternalName' }, [], [])).toBe('ClusterIP');
    expect(resolveServiceCardType('svc-1', { serviceType: ' nodeport ' }, [], [])).toBe('ClusterIP');
    expect(resolveServiceCardType('svc-1', {}, [], [])).toBe('ClusterIP');
    expect(resolveServiceCardType('svc-1', { serviceType: 'NodePort' }, [], [])).toBe('NodePort');
  });

  it('reports Headless for the Headless pseudo type and StatefulSet-targeted ClusterIP', () => {
    expect(resolveServiceCardType('svc-1', { serviceType: 'Headless' }, [], [])).toBe('Headless');

    const statefulNodes = [{ id: 'sts-1', type: 'StatefulSet', data: { label: 'db' } }];
    expect(
      resolveServiceCardType('svc-1', { serviceType: 'ClusterIP', selector: 'db' }, statefulNodes, [])
    ).toBe('Headless');
  });

  it('derives Headless from an edge to a StatefulSet', () => {
    const statefulNodes = [{ id: 'sts-1', type: 'StatefulSet', data: { label: 'db' } }];
    const edges = [{ source: 'svc-1', target: 'sts-1' }];
    expect(resolveServiceCardType('svc-1', { serviceType: 'ClusterIP' }, statefulNodes, edges)).toBe('Headless');
  });

  it('does not force NodePort/LoadBalancer to Headless when targeting a StatefulSet', () => {
    const statefulNodes = [{ id: 'sts-1', type: 'StatefulSet', data: { label: 'db' } }];
    expect(
      resolveServiceCardType('svc-1', { serviceType: 'NodePort', selector: 'db' }, statefulNodes, [])
    ).toBe('NodePort');
  });

  it('defaults to ClusterIP when the YAML type is excluded, unless headless applies', () => {
    expect(
      resolveServiceCardType('svc-1', { serviceType: 'NodePort', yamlSettings: { serviceType: false } }, [], [])
    ).toBe('ClusterIP');

    const statefulNodes = [{ id: 'sts-1', type: 'StatefulSet', data: { label: 'db' } }];
    expect(
      resolveServiceCardType(
        'svc-1',
        { serviceType: 'ClusterIP', selector: 'db', yamlSettings: { serviceType: false } },
        statefulNodes,
        []
      )
    ).toBe('Headless');
  });
});

describe('isServiceTargetingIngress', () => {
  const ingressNodes = [{ id: 'ing-1', type: 'Ingress', data: { label: 'gateway' } }];

  it('matches NodePort and LoadBalancer via selector, ingressTargets, or outgoing edge', () => {
    const nodeMap = new Map(ingressNodes.map((node) => [node.id, node]));
    expect(
      isServiceTargetingIngress(
        { id: 'svc-1', data: { serviceType: 'NodePort', selector: 'gateway' } },
        nodeMap,
        new Map()
      )
    ).toBe(true);
    expect(
      isServiceTargetingIngress(
        { id: 'svc-1', data: { serviceType: 'LoadBalancer', ingressTargets: ['stale'] } },
        nodeMap,
        new Map()
      )
    ).toBe(true);
    expect(
      isServiceTargetingIngress(
        { id: 'svc-1', data: { serviceType: 'LoadBalancer' } },
        nodeMap,
        new Map([['svc-1', [{ source: 'svc-1', target: 'ing-1' }]]])
      )
    ).toBe(true);
  });

  it('ignores ClusterIP services and non-ingress selectors', () => {
    const nodeMap = new Map(ingressNodes.map((node) => [node.id, node]));
    expect(
      isServiceTargetingIngress(
        { id: 'svc-1', data: { serviceType: 'ClusterIP', selector: 'gateway' } },
        nodeMap,
        new Map()
      )
    ).toBe(false);
    expect(
      isServiceTargetingIngress(
        { id: 'svc-1', data: { serviceType: 'NodePort', selector: 'app' } },
        nodeMap,
        new Map()
      )
    ).toBe(false);
  });
});

describe('resolveServiceCardSelectorDisplay', () => {
  const ingressNodes = [{ id: 'ing-1', type: 'Ingress', data: { label: 'gateway' } }];

  it('shows Routing Target for NodePort selector matching an Ingress', () => {
    expect(
      resolveServiceCardSelectorDisplay(
        'svc-1',
        { serviceType: 'NodePort', selector: 'gateway' },
        ingressNodes,
        []
      )
    ).toEqual({ isSelectorValid: true, selectorText: 'gateway', isIngressTarget: true });
  });

  it('shows Routing Target for a LoadBalancer connected to an Ingress by edge', () => {
    expect(
      resolveServiceCardSelectorDisplay(
        'svc-1',
        { serviceType: 'LoadBalancer' },
        ingressNodes,
        [{ source: 'svc-1', target: 'ing-1' }]
      )
    ).toEqual({ isSelectorValid: true, selectorText: 'gateway', isIngressTarget: true });
  });

  it('marks stale ingressTargets as a routing target with no valid target', () => {
    expect(
      resolveServiceCardSelectorDisplay(
        'svc-1',
        { serviceType: 'LoadBalancer', ingressTargets: ['stale'] },
        ingressNodes,
        []
      )
    ).toEqual({ isSelectorValid: false, selectorText: '---', isIngressTarget: true });
  });

  it('sanitizes labels and selectors when matching a workload', () => {
    const deploymentNodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'My App' } }];
    expect(
      resolveServiceCardSelectorDisplay('svc-1', { selector: 'my-app' }, deploymentNodes, [])
    ).toEqual({ isSelectorValid: true, selectorText: 'my-app', isIngressTarget: false });
    expect(
      resolveServiceCardSelectorDisplay('svc-1', { selector: 'My App' }, deploymentNodes, [])
    ).toEqual({ isSelectorValid: true, selectorText: 'my-app', isIngressTarget: false });
  });

  it('derives the selector from a connected workload edge when data.selector is empty', () => {
    const deploymentNodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'api' } }];
    expect(
      resolveServiceCardSelectorDisplay(
        'svc-1',
        {},
        deploymentNodes,
        [{ source: 'svc-1', target: 'dep-1' }]
      )
    ).toEqual({ isSelectorValid: true, selectorText: 'api', isIngressTarget: false });
  });

  it('falls back to the sanitized Service name when no selector or edge exists', () => {
    const deploymentNodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'api' } }];
    expect(
      resolveServiceCardSelectorDisplay('svc-1', { label: 'API' }, deploymentNodes, [])
    ).toEqual({ isSelectorValid: true, selectorText: 'api', isIngressTarget: false });
  });

  it('rejects cross-namespace matches and node-id-only matches', () => {
    const crossNamespaceNodes = [
      { id: 'dep-1', type: 'Deployment', data: { label: 'api', namespace: 'ns-b' } },
    ];
    expect(
      resolveServiceCardSelectorDisplay(
        'svc-1',
        { selector: 'api', namespace: 'ns-a' },
        crossNamespaceNodes,
        []
      )
    ).toEqual({ isSelectorValid: false, selectorText: '---', isIngressTarget: false });

    const idOnlyNodes = [{ id: 'dep-nolabel', type: 'Deployment', data: {} }];
    expect(
      resolveServiceCardSelectorDisplay('svc-1', { selector: 'dep-nolabel' }, idOnlyNodes, [])
    ).toEqual({ isSelectorValid: false, selectorText: '---', isIngressTarget: false });
  });
});

describe('resolveServiceCardDisplay', () => {
  it('computes once per nodes/edges pair and returns the cached display', () => {
    const serviceData = { label: 'api', selector: 'api', port: 8080 };
    const nodes = [
      { id: 'svc-1', type: 'Service', data: serviceData },
      { id: 'dep-1', type: 'Deployment', data: { label: 'api', port: 3000 } },
    ];
    const edges = [{ source: 'svc-1', target: 'dep-1' }];

    const first = resolveServiceCardDisplay('svc-1', serviceData, nodes, edges);
    const second = resolveServiceCardDisplay('svc-1', serviceData, nodes, edges);

    expect(first).toBe(second);
    expect(first).toEqual({
      isSelectorValid: true,
      selectorText: 'api',
      isIngressTarget: false,
      port: 8080,
      targetPort: 3000,
      serviceType: 'ClusterIP',
    });
  });

  it('reuses cached displays when only UI position or runtime data changes', () => {
    const serviceData = { label: 'cache-app-svc', selector: 'cache-app', port: 8080 };
    const nodes = [
      { id: 'svc-cache', type: 'Service', data: serviceData },
      { id: 'dep-cache', type: 'Deployment', data: { label: 'cache-app', port: 3000 } },
    ];
    const edges = [{ source: 'svc-cache', target: 'dep-cache' }];
    const first = resolveServiceCardDisplay('svc-cache', serviceData, nodes, edges);

    const movedNodes = nodes.map((node, position) => ({
      ...node,
      position: { x: position * 10, y: position * 5 },
    }));
    const movedEdges = edges.map((edge) => ({ ...edge }));
    expect(resolveServiceCardDisplay('svc-cache', serviceData, movedNodes, movedEdges)).toBe(first);

    const trafficNodes = nodes.map((node) =>
      node.id === 'dep-cache' ? { ...node, data: { ...node.data, currentTraffic: 42 } } : node
    );
    expect(resolveServiceCardDisplay('svc-cache', serviceData, trafficNodes, edges)).toBe(first);
  });

  it('rebuilds cached displays when structural config changes', () => {
    const serviceData = { label: 'rebuild-app-svc', selector: 'rebuild-app', port: 8080 };
    const nodes = [
      { id: 'svc-rebuild', type: 'Service', data: serviceData },
      { id: 'dep-rebuild', type: 'Deployment', data: { label: 'rebuild-app', port: 3000 } },
    ];
    const edges = [{ source: 'svc-rebuild', target: 'dep-rebuild' }];
    const first = resolveServiceCardDisplay('svc-rebuild', serviceData, nodes, edges);

    const renamedNodes = nodes.map((node) =>
      node.id === 'dep-rebuild' ? { ...node, data: { ...node.data, label: 'rebuild-app-v2' } } : node
    );
    const second = resolveServiceCardDisplay('svc-rebuild', serviceData, renamedNodes, edges);

    expect(second).not.toBe(first);
    expect(second.selectorText).toBe('rebuild-app-v2');
  });

  it('falls back to a direct calculation when the Service node is not in nodes', () => {
    const nodes = [{ id: 'dep-1', type: 'Deployment', data: { label: 'api' } }];
    expect(resolveServiceCardDisplay('svc-missing', { selector: 'api' }, nodes, [])).toEqual({
      isSelectorValid: true,
      selectorText: 'api',
      isIngressTarget: false,
      port: 80,
      targetPort: 80,
      serviceType: 'ClusterIP',
    });
  });
});
