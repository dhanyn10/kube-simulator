import { describe, it, expect, vi } from 'vitest';
import { scenarios } from '@/features/scenarios';
import { useFlowStore } from '@/store';
import { isServiceSelectorMatching } from '@/features/simulation';

const WORKLOAD_TYPES = ['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet'];

const buildEdgeMap = (edges: any[]): Map<string, any[]> => {
  const edgeMap = new Map<string, any[]>();
  for (const edge of edges) {
    const outgoing = edgeMap.get(edge.source) || [];
    outgoing.push(edge);
    edgeMap.set(edge.source, outgoing);
  }
  return edgeMap;
};

describe('Scenarios', () => {
  it('should have scenarios defined', () => {
    expect(scenarios.length).toBeGreaterThan(0);
  });

  it('should provide scenarios in all three difficulty tiers', () => {
    const tiers = new Set(scenarios.map((scenario) => scenario.difficulty));
    expect(tiers).toEqual(new Set(['Basic', 'Intermediate', 'Advanced']));
  });

  it('should be sorted by level weight', () => {
    const levelWeight = {
      'Basic': 0,
      'Intermediate': 1,
      'Advanced': 2
    };

    for (let i = 0; i < scenarios.length - 1; i++) {
      const currentLevel = scenarios[i].level;
      const nextLevel = scenarios[i+1].level;
      expect(levelWeight[currentLevel]).toBeLessThanOrEqual(levelWeight[nextLevel]);
    }
  });

  it('should have required properties for each scenario', () => {
    scenarios.forEach(scenario => {
      expect(scenario.id).toBeDefined();
      expect(scenario.name).toBeDefined();
      expect(scenario.level).toBeDefined();
      expect(scenario.difficulty).toBeDefined();
      expect(['Basic', 'Intermediate', 'Advanced']).toContain(scenario.difficulty);
      expect(scenario.description).toBeDefined();
      expect(scenario.data).toBeDefined();
      expect(Array.isArray(scenario.data.nodes)).toBe(true);
      expect(Array.isArray(scenario.data.edges)).toBe(true);
    });
  });

  it('should not contain legacy runtime or webserver fields and should specify images on workloads', () => {
    scenarios.forEach(scenario => {
      scenario.data.nodes.forEach(node => {
        const nodeType = node.type || node.data?.type;
        const data = node.data || {};

        if (['Pod', 'Deployment', 'ReplicaSet'].includes(nodeType)) {
          expect(data.runtime).toBeUndefined();
          expect(data.webserver).toBeUndefined();
          expect(typeof data.image).toBe('string');
          expect(data.image.trim().length).toBeGreaterThan(0);
        }
      });
    });
  });

  it('handles pvc scenarios where difficulty is missing and level is used', async () => {
    vi.resetModules();
    vi.doMock('@/features/scenarios/pvc-scenarios.json', () => ({
      default: [
        {
          id: 'pvc-fallback-level',
          name: 'Fallback Level PVC',
          level: 'Intermediate',
          description: 'Testing level fallback without difficulty',
          data: { nodes: [], edges: [] }
        }
      ]
    }));

    const { scenarios: reloadedScenarios } = await import('@/features/scenarios');
    const matched = reloadedScenarios.find(s => s.id === 'pvc-fallback-level');
    expect(matched).toBeDefined();
    expect(matched?.level).toBe('Intermediate');
    expect(matched?.difficulty).toBe('Intermediate');
    expect(matched?.data.nodes).toEqual([]);

    vi.doUnmock('@/features/scenarios/pvc-scenarios.json');
  });

  it('includes multi-worker traffic policy scenario covering all worker and policy options', () => {
    const workerScenario = scenarios.find(s => s.id === 'worker-traffic-policy');
    expect(workerScenario).toBeDefined();
    expect(workerScenario?.level).toBe('Intermediate');

    const nodes = workerScenario!.data.nodes;
    const services = nodes.filter(n => n.type === 'Service');
    const pods = nodes.filter(n => n.type === 'Pod');

    // Covers both NodePort and LoadBalancer
    expect(services.some(s => s.data.serviceType === 'NodePort')).toBe(true);
    expect(services.some(s => s.data.serviceType === 'LoadBalancer')).toBe(true);

    // Covers both Cluster and Local externalTrafficPolicy
    expect(services.some(s => s.data.externalTrafficPolicy === 'Cluster')).toBe(true);
    expect(services.some(s => s.data.externalTrafficPolicy === 'Local')).toBe(true);

    // Covers entryNode configuration
    expect(services.every(s => s.data.entryNode)).toBe(true);

    // Covers assignedNode across all 3 workers
    const assignedNodes = pods.map(p => p.data.assignedNode);
    expect(assignedNodes).toContain('worker-1');
    expect(assignedNodes).toContain('worker-2');
    expect(assignedNodes).toContain('worker-3');

    // NodePort service must select both worker-2 and worker-3 replicas
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const edgeMap = buildEdgeMap(workerScenario!.data.edges);
    const nodePortService = services.find(s => s.data.serviceType === 'NodePort')!;
    const podW2 = nodeMap.get('pod-w2');
    const podW3 = nodeMap.get('pod-w3');
    expect(podW2?.parentId).toBe('dep-worker-pods');
    expect(podW3?.parentId).toBe('dep-worker-pods');
    expect(isServiceSelectorMatching(nodePortService, podW2, nodes, edgeMap)).toBe(true);
    expect(isServiceSelectorMatching(nodePortService, podW3, nodes, edgeMap)).toBe(true);
  });

  it('routes advanced-scaling LoadBalancer to Ingress via selector and ingressTargets', () => {
    const scenario = scenarios.find(s => s.id === 'advanced-scaling');
    expect(scenario).toBeDefined();

    const nodes = scenario!.data.nodes;
    const edges = scenario!.data.edges;
    const lbService = nodes.find(n => n.id === 'lb-service-adv');
    const ingress = nodes.find(n => n.id === 'ingress-adv');

    expect(lbService?.data.serviceType).toBe('LoadBalancer');
    expect(lbService?.data.selector).toBe('prod-ingress');
    expect(lbService?.data.ingressTargets).toEqual(['prod-ingress']);
    expect(ingress).toBeDefined();
    expect(edges.find(e => e.source === 'lb-service-adv' && e.target === 'ingress-adv')).toBeDefined();
  });

  it('has a matching Service selector for every Service-to-workload edge', () => {
    scenarios.forEach((scenario) => {
      const nodes = scenario.data.nodes;
      const edges = scenario.data.edges;
      const nodeMap = new Map(nodes.map(n => [n.id, n]));
      const edgeMap = buildEdgeMap(edges);

      edges.forEach((edge) => {
        const source = nodeMap.get(edge.source);
        const target = nodeMap.get(edge.target);
        let serviceNode: any;
        let workloadNode: any;

        if (source?.type === 'Service' && WORKLOAD_TYPES.includes(target?.type)) {
          serviceNode = source;
          workloadNode = target;
        } else if (target?.type === 'Service' && WORKLOAD_TYPES.includes(source?.type)) {
          serviceNode = target;
          workloadNode = source;
        } else {
          return;
        }

        expect(
          isServiceSelectorMatching(serviceNode, workloadNode, nodes, edgeMap),
          `${scenario.id} edge ${edge.id}: ${serviceNode.id} -> ${workloadNode.id}`
        ).toBe(true);
      });
    });
  });

  it('includes multi-worker replica spread scenario with deployment replicas on all 3 workers', () => {
    const spread = scenarios.find(s => s.id === 'multi-worker-spread');
    expect(spread).toBeDefined();
    const nodes = spread!.data.nodes;
    const webPods = nodes.filter(n => n.type === 'Pod' && n.parentId === 'dep-spread-web');
    const apiPods = nodes.filter(n => n.type === 'Pod' && n.parentId === 'dep-spread-api');

    expect(new Set(webPods.map(p => p.data.assignedNode))).toEqual(new Set(['worker-1', 'worker-2', 'worker-3']));
    expect(apiPods.map(p => p.data.assignedNode)).not.toContain('worker-1');

    const services = nodes.filter(n => n.type === 'Service');
    expect(services.filter(s => s.data.selector === 'web-app').map(s => s.data.externalTrafficPolicy).sort()).toEqual(['Cluster', 'Local']);
    expect(services.find(s => s.data.selector === 'api-app')?.data.externalTrafficPolicy).toBe('Local');
  });

  it('configures LoadBalanced App scenario with LoadBalancer routing to Ingress using ingressTargets and selector', () => {
    const lbScenario = scenarios.find((s) => s.id === 'intermediate-lb');
    expect(lbScenario).toBeDefined();

    const nodes = lbScenario!.data.nodes;
    const edges = lbScenario!.data.edges;

    const lbService = nodes.find((n) => n.id === 'lb-service-int');
    const ingress = nodes.find((n) => n.id === 'ingress-int');
    const clusterIpSvc = nodes.find((n) => n.id === 'service-int');
    const deployment = nodes.find((n) => n.id === 'deployment-int');

    expect(lbService).toBeDefined();
    expect(ingress).toBeDefined();
    expect(clusterIpSvc).toBeDefined();
    expect(deployment).toBeDefined();

    expect(lbService?.data.serviceType).toBe('LoadBalancer');
    expect(lbService?.data.selector).toBe('main-ingress');
    expect(lbService?.data.ingressTargets).toEqual(['main-ingress']);

    const lbToIngressEdge = edges.find((e) => e.source === 'lb-service-int' && e.target === 'ingress-int');
    expect(lbToIngressEdge).toBeDefined();

    expect(ingress?.data.backendServiceName).toBe('app-service');
    expect(clusterIpSvc?.data.serviceType).toBe('ClusterIP');
    expect(clusterIpSvc?.data.selector).toBe('app-deployment');
  });

  it('loads scenario into store and starts simulation successfully', () => {
    const basicScenario = scenarios.find((s) => s.id === 'basic-web')!;
    expect(basicScenario).toBeDefined();

    useFlowStore.setState({
      nodes: basicScenario.data.nodes,
      edges: basicScenario.data.edges,
      isSimulating: false,
    });

    const { startSimulation, stopSimulation } = useFlowStore.getState();
    expect(() => startSimulation()).not.toThrow();
    expect(useFlowStore.getState().isSimulating).toBe(true);

    stopSimulation();
    expect(useFlowStore.getState().isSimulating).toBe(false);
  });

  it('falls back to Basic and inline node/edge arrays when metadata is missing', async () => {
    vi.resetModules();
    vi.doMock('@/features/scenarios/config-scenarios.json', () => ({
      default: [
        {
          id: 'config-no-meta',
          name: 'No Meta',
          description: 'Missing difficulty, level, and data wrapper',
          nodes: [{ id: 'n1' }],
          edges: [{ id: 'e1' }],
        },
        {
          id: 'config-empty',
          name: 'Empty',
          description: 'Missing difficulty, level, data, nodes, and edges',
        },
      ],
    }));

    try {
      const { scenarios: reloaded } = await import('@/features/scenarios');

      const noMeta = reloaded.find((scenario) => scenario.id === 'config-no-meta');
      expect(noMeta?.difficulty).toBe('Basic');
      expect(noMeta?.level).toBe('Basic');
      expect(noMeta?.data).toEqual({ nodes: [{ id: 'n1' }], edges: [{ id: 'e1' }] });

      const empty = reloaded.find((scenario) => scenario.id === 'config-empty');
      expect(empty?.data).toEqual({ nodes: [], edges: [] });
    } finally {
      vi.doUnmock('@/features/scenarios/config-scenarios.json');
      vi.resetModules();
    }
  });
});
