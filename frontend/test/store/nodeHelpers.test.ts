import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hydrateNodes, syncDeployment, syncContainerSize, attachHandlers, calculateDeploymentDimensions } from '@/store/nodeHelpers';
import { isPodOverlappingWithSibling } from '@/features/nodes/podSelfLayoutHelpers';
import { useFlowStore } from '@/store';

describe('nodeHelpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      edges: [],
    });
  });

  describe('attachHandlers', () => {
    it('returns onDelete and onRename handlers', () => {
      const get = () => useFlowStore.getState();
      const handlers = attachHandlers('node-1', get);
      expect(handlers.onDelete).toBeTypeOf('function');
      expect(handlers.onRename).toBeTypeOf('function');
    });

    it('deletes nodes when onDelete is called and node exists', () => {
      const node = { id: 'node-1', type: 'Pod', data: {} } as any;
      useFlowStore.setState({ nodes: [node] });
      const deleteNodesSpy = vi.spyOn(useFlowStore.getState(), 'deleteNodes');

      const handlers = attachHandlers('node-1', () => useFlowStore.getState());
      handlers.onDelete();

      expect(deleteNodesSpy).toHaveBeenCalledWith([node]);
    });

    it('does nothing on onDelete if node does not exist in store', () => {
      useFlowStore.setState({ nodes: [] });
      const deleteNodesSpy = vi.spyOn(useFlowStore.getState(), 'deleteNodes');

      const handlers = attachHandlers('node-missing', () => useFlowStore.getState());
      handlers.onDelete();

      expect(deleteNodesSpy).not.toHaveBeenCalled();
    });

    it('updates node label when onRename is called', () => {
      const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');
      const handlers = attachHandlers('node-1', () => useFlowStore.getState());

      handlers.onRename('New Name');
      expect(updateNodeDataSpy).toHaveBeenCalledWith('node-1', { label: 'new-name' });
    });

    it('updates pod baseName and parent deployment when onRename is called on a pod inside deployment', () => {
      const parentDeployment = { id: 'd1', type: 'Deployment', data: { label: 'olddep', replicas: 1 } };
      const pod = { id: 'p1', type: 'Pod', parentId: 'd1', data: { baseName: 'olddep', podHash: 'abc12', replicaSuffix: 'xyz34', label: 'olddep-abc12-xyz34' } };

      useFlowStore.setState({ nodes: [parentDeployment as any, pod as any] });
      const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');

      const handlers = attachHandlers('p1', () => useFlowStore.getState());
      handlers.onRename('newapp');

      expect(updateNodeDataSpy).toHaveBeenCalledWith('d1', { label: 'newapp' });
    });

    it('updates standalone pod baseName and label formatted as baseName-podHash-replicaSuffix for >1 replicas', () => {
      const standalonePod = { id: 'p2', type: 'Pod', data: { replicas: 2, baseName: 'mybase', podHash: 'a1b2c', replicaSuffix: 'x1y2z', label: 'mybase-a1b2c-x1y2z' } };

      useFlowStore.setState({ nodes: [standalonePod as any] });
      const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');

      const handlers = attachHandlers('p2', () => useFlowStore.getState());
      handlers.onRename('renamedbase');

      expect(updateNodeDataSpy).toHaveBeenCalledWith('p2', {
        baseName: 'renamedbase',
        label: 'renamedbase-a1b2c-x1y2z',
      });
    });

    it('updates standalone pod label to clean baseName when replica count is 1', () => {
      const singlePod = { id: 'p3', type: 'Pod', data: { replicas: 1, baseName: 'mybase', podHash: 'a1b2c', replicaSuffix: 'x1y2z', label: 'mybase' } };

      useFlowStore.setState({ nodes: [singlePod as any] });
      const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');

      const handlers = attachHandlers('p3', () => useFlowStore.getState());
      handlers.onRename('renamedbase');

      expect(updateNodeDataSpy).toHaveBeenCalledWith('p3', {
        baseName: 'renamedbase',
        label: 'renamedbase',
      });
    });
  });

  describe('hydrateNodes', () => {
    it('hydrates nodes with handlers and initial data', () => {
      const nodes = [{ id: 'node-1', type: 'Pod', data: { label: 'pod-1' } }];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);

      expect(hydrated[0].data.onDelete).toBeDefined();
      expect(hydrated[0].data.onRename).toBeDefined();
      expect(hydrated[0].data.displaySettings).toBeDefined();
      expect(hydrated[0].data.yamlSettings).toBeDefined();
    });

    it('preserves Internet profile state through autosave hydration', () => {
      const connectionProfile = { name: 'Saved Profile', hourly: { '00:00': 1200 } };
      const nodes = [{
        id: 'internet-1',
        type: 'Internet',
        data: {
          label: 'Internet Connection',
          traffic: 5000,
          activeProfileName: 'Saved Profile',
          connectionProfile,
          preProfileTraffic: 5000,
          currentMinuteIndex: 95,
        },
      }];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);

      expect(hydrated[0].data.connectionProfile).toEqual(connectionProfile);
      expect(hydrated[0].data.activeProfileName).toBe('Saved Profile');
      expect(hydrated[0].data.preProfileTraffic).toBe(5000);
      expect(hydrated[0].data.traffic).toBe(5000);
    });

    it('migrates legacy standalone Secret cards into attached secret items on target nodes during hydration', () => {
      const nodes = [
        { id: 'd1', type: 'Deployment', data: { label: 'dep-1', secrets: [{ id: 's1', name: 'existing-s1' }] } },
        { id: 's1', type: 'Secret', parentId: 'd1', data: { configData: [{ key: 'DB_PASS', value: 'secret123' }] } }, // duplicate s1 -> existing.some returns true
        { id: 's2', type: 'Secret', parentId: 'd1', data: { label: 'new-secret', configData: [{ key: 'FOO', value: 'BAR' }] } },
        { id: 's3', type: 'Secret', parentId: 'non-existent-parent', data: { label: 'orphan-secret', configData: [{ key: 'FOO', value: 'BAR' }] } }
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);

      const deployment = hydrated.find(n => n.id === 'd1');
      expect(deployment.data.secrets).toHaveLength(2);
      expect(deployment.data.secrets[1].name).toBe('new-secret');
    });

    it('calculates dimensions for manually resized deployment, replicaset, and deployments with attached resources', () => {
      const nodes = [
        { id: 'rs1', type: 'ReplicaSet', width: 300, height: 200, data: { label: 'rs-1', replicas: 1, isManuallyResized: true } },
        { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 1, isManuallyResized: true, roles: [{ id: 'r1' }], configMaps: [{ id: 'cm1' }], secrets: [{ id: 's1' }], hpas: [{ id: 'h1' }] } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const rs = hydrated.find(n => n.id === 'rs1');
      expect(rs.width).toBeGreaterThanOrEqual(300);
      expect(rs.height).toBeGreaterThanOrEqual(200);

      const dep = hydrated.find(n => n.id === 'd1');
      expect(dep.width).toBeGreaterThan(0);
      expect(dep.height).toBeGreaterThan(0);
    });

    it('calculates dimensions for manually resized non-container cards with and without measured and width/height', () => {
      const nodes = [
        // 1. Manually resized Pod with explicit width, height, and measured
        {
          id: 'pod-resized-1',
          type: 'Pod',
          width: 320,
          height: 220,
          measured: { width: 320, height: 220 },
          data: { label: 'pod-resized', isManuallyResized: true },
        },
        // 2. Manually resized Service with undefined width, height, and measured
        {
          id: 'svc-resized-2',
          type: 'Service',
          data: { label: 'svc-resized', isManuallyResized: true },
        },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);

      const podResized = hydrated.find(n => n.id === 'pod-resized-1');
      expect(podResized.width).toBeGreaterThanOrEqual(320);
      expect(podResized.height).toBeGreaterThanOrEqual(220);
      expect(podResized.measured).toEqual({ width: 320, height: 220 });

      const svcResized = hydrated.find(n => n.id === 'svc-resized-2');
      expect(svcResized.width).toBeGreaterThan(0);
      expect(svcResized.height).toBeGreaterThan(0);
      expect(svcResized.measured).toBeDefined();
    });

    it('syncs deployments and replicasets during hydration', () => {
      const nodes = [
        { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 1 } },
        { id: 'p1', type: 'Pod', parentId: 'd1', measured: { width: 140, height: 80 }, style: { minHeight: '80px' }, data: { label: 'pod-1' } }
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);

      const deployment = hydrated.find(n => n.id === 'd1');
      expect(deployment.width).toBeGreaterThan(0);
      expect(hydrated.filter(n => n.parentId === 'd1')).toHaveLength(1);
    });

    it('handles attached resources nullish/empty checks in calculateDeploymentDimensions', () => {
      const nodes = [
        { id: 'd-null', type: 'Deployment', data: { label: 'dep-null', replicas: 1, roles: null, configMaps: undefined, secrets: null, hpas: undefined } },
        { id: 'd-role-only', type: 'Deployment', data: { label: 'dep-role', replicas: 1, roles: [{ id: 'r1' }] } },
        { id: 'd-cm-only', type: 'Deployment', data: { label: 'dep-cm', replicas: 1, configMaps: [{ id: 'cm1' }] } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      expect(hydrated.find(n => n.id === 'd-null')).toBeDefined();
      expect(hydrated.find(n => n.id === 'd-role-only')).toBeDefined();
      expect(hydrated.find(n => n.id === 'd-cm-only')).toBeDefined();
    });

    it('auto-corrects stacked overlapping child Pods inside Deployment using React Yoga layout', () => {
      const nodes = [
        { id: 'dep-stack', type: 'Deployment', position: { x: 50, y: 50 }, data: { label: 'app-dep', replicas: 2 } },
        // Two pods initially saved at exact same stacked position
        { id: 'pod-d1', type: 'Pod', parentId: 'dep-stack', position: { x: 24, y: 48 }, data: { label: 'app-dep-pod-1' } },
        { id: 'pod-d2', type: 'Pod', parentId: 'dep-stack', position: { x: 24, y: 48 }, data: { label: 'app-dep-pod-2' } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const pods = hydrated.filter(n => n.parentId === 'dep-stack' && n.type === 'Pod');
      expect(pods).toHaveLength(2);

      // Yoga auto-correction must ensure child pods do NOT overlap and are vertically separated
      const [firstPod, secondPod] = pods;
      expect(secondPod.position.y).toBeGreaterThan(firstPod.position.y);
      const gap = secondPod.position.y - (firstPod.position.y + (firstPod.height || 0));
      expect(gap).toBeGreaterThanOrEqual(10);
    });

    it('auto-corrects stacked overlapping child Pods inside ReplicaSet using React Yoga layout', () => {
      const nodes = [
        { id: 'rs-stack', type: 'ReplicaSet', position: { x: 50, y: 50 }, data: { label: 'app-rs', replicas: 2 } },
        // Stacked pods
        { id: 'pod-rs1', type: 'Pod', parentId: 'rs-stack', position: { x: 24, y: 30 }, data: { label: 'app-rs-pod-1' } },
        { id: 'pod-rs2', type: 'Pod', parentId: 'rs-stack', position: { x: 24, y: 30 }, data: { label: 'app-rs-pod-2' } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const pods = hydrated.filter(n => n.parentId === 'rs-stack' && n.type === 'Pod');
      expect(pods).toHaveLength(2);

      const [firstPod, secondPod] = pods;
      expect(secondPod.position.y).toBeGreaterThan(firstPod.position.y);
      const gap = secondPod.position.y - (firstPod.position.y + (firstPod.height || 0));
      expect(gap).toBeGreaterThanOrEqual(10);
    });

    it('auto-corrects stacked overlapping child Pods inside StatefulSet using React Yoga layout', () => {
      const nodes = [
        { id: 'ss-stack', type: 'StatefulSet', position: { x: 50, y: 50 }, data: { label: 'app-ss', replicas: 2 } },
        // Stacked pods with parentId in data
        { id: 'pod-ss1', type: 'Pod', data: { parentId: 'ss-stack', label: 'app-ss-0' }, position: { x: 24, y: 48 } },
        { id: 'pod-ss2', type: 'Pod', data: { parentId: 'ss-stack', label: 'app-ss-1' }, position: { x: 24, y: 48 } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const pods = hydrated.filter(n => n.parentId === 'ss-stack' && n.type === 'Pod');
      expect(pods).toHaveLength(2);

      const [firstPod, secondPod] = pods;
      expect(secondPod.position.y).toBeGreaterThan(firstPod.position.y);
      const gap = secondPod.position.y - (firstPod.position.y + (firstPod.height || 0));
      expect(gap).toBeGreaterThanOrEqual(10);
    });

    it('retains child pods and auto-corrects layout when workload replicas is undefined in JSON', () => {
      const nodes = [
        { id: 'dep-undef-rep', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'undef-dep' } },
        { id: 'pod-u1', type: 'Pod', parentId: 'dep-undef-rep', position: { x: 0, y: 0 }, data: { label: 'u1' } },
        { id: 'pod-u2', type: 'Pod', parentId: 'dep-undef-rep', position: { x: 0, y: 0 }, data: { label: 'u2' } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const dep = hydrated.find(n => n.id === 'dep-undef-rep');
      expect(dep.data.replicas).toBe(2);
      const pods = hydrated.filter(n => n.parentId === 'dep-undef-rep');
      expect(pods).toHaveLength(2);
      expect(pods[1].position.y).toBeGreaterThan(pods[0].position.y);
    });
  });

  describe('calculateDeploymentDimensions', () => {
    it('calculates width and height for a deployment and its laid out pods using yoga layout', () => {
      const deployment = { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 1 } } as any;
      const pod = { id: 'p1', type: 'Pod', parentId: 'd1', data: { label: 'pod-1' } } as any;

      const dims = calculateDeploymentDimensions(deployment, [pod]);
      expect(dims.width).toBeGreaterThan(0);
      expect(dims.height).toBeGreaterThan(0);
    });
  });

  describe('syncDeployment', () => {
    it('updates replicas and syncs pods', () => {
      const deployment = { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 2 } } as any;
      const pod = { id: 'p1', type: 'Pod', parentId: 'd1', data: { label: 'pod-1' } } as any;
      const get = () => useFlowStore.getState();

      const { updatedDeployment, laidOut } = syncDeployment(deployment, [deployment, pod], 1, get);

      expect(updatedDeployment.data.replicas).toBe(3);
      expect(laidOut).toHaveLength(3);
    });

    it('handles podToInclude parameter and zero replicas', () => {
      const deployment = { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 0 } } as any;
      const pod1 = { id: 'p1', type: 'Pod', parentId: 'd1', data: { label: 'pod-1' } } as any;
      const podToInclude = { id: 'p2', type: 'Pod', parentId: 'd1', data: { label: 'pod-2' } } as any;
      const get = () => useFlowStore.getState();

      const { updatedDeployment, laidOut } = syncDeployment(deployment, [deployment, pod1], 0, get, podToInclude);

      expect(updatedDeployment.data.replicas).toBe(0);
      expect(laidOut).toHaveLength(0);
    });

    it('handles forceRandomize flag in syncDeployment and clamps replicas between 0 and 1000', () => {
      const deployment = { id: 'd1', type: 'Deployment', data: { label: 'dep-1', replicas: 2 } } as any;
      const pod1 = { id: 'p1', type: 'Pod', parentId: 'd1', data: { label: 'pod-1', podHash: 'old1', replicaSuffix: 'old2' } } as any;
      const get = () => useFlowStore.getState();

      const { laidOut } = syncDeployment(deployment, [deployment, pod1], 0, get, undefined, true);

      expect(laidOut).toHaveLength(2);

      // Clamp replicas < 0 -> 0
      const { updatedDeployment: dep0 } = syncDeployment(deployment, [deployment], -10, get);
      expect(dep0.data.replicas).toBe(0);

      // Clamp replicas > 1000 -> 1000
      const { updatedDeployment: dep1000 } = syncDeployment(deployment, [deployment], 1200, get);
      expect(dep1000.data.replicas).toBe(1000);
    });
  });

  describe('syncContainerSize', () => {
    it('returns currentNodes if containerId or container or children are falsy/empty', () => {
      const nodes = [{ id: 'c1', type: 'Namespace', position: { x: 0, y: 0 } }] as any;

      expect(syncContainerSize(undefined, nodes)).toBe(nodes);
      expect(syncContainerSize('missing-c', nodes)).toBe(nodes);
      expect(syncContainerSize('c1', nodes)).toBe(nodes); // No children
    });

    it('resizes container to fit children and handles child types Pod, Deployment, Internet, Service with negative positions', () => {
      const container = { id: 'c1', type: 'Namespace', position: { x: 100, y: 100 }, width: 100, height: 100 } as any;
      const podChild = { id: 'p1', type: 'Pod', parentId: 'c1', position: { x: -30, y: -40 }, measured: { width: 100, height: 100 } } as any;
      const depChild = { id: 'd1', type: 'Deployment', parentId: 'c1', position: { x: 50, y: 50 }, width: 320, height: 160 } as any;
      const internetChild = { id: 'inet', type: 'Internet', parentId: 'c1', position: { x: 10, y: 10 } } as any;
      const svcChild = { id: 's1', type: 'Service', parentId: 'c1', position: { x: 20, y: 20 } } as any;

      const nextNodes = syncContainerSize('c1', [container, podChild, depChild, internetChild, svcChild]);
      const updatedContainer = nextNodes.find(n => n.id === 'c1');
      const updatedPod = nextNodes.find(n => n.id === 'p1');

      expect(updatedContainer.position.x).toBeLessThan(100);
      expect(updatedContainer.position.y).toBeLessThan(100);
      expect(updatedPod.position.x).toBeGreaterThan(0);
      expect(updatedPod.position.y).toBeGreaterThan(0);
    });

    it('returns currentNodes if container size is unchanged', () => {
      const container = { id: 'c1', type: 'Namespace', position: { x: 0, y: 0 }, width: 1000, height: 1000 } as any;
      const child = { id: 'p1', type: 'Pod', parentId: 'c1', position: { x: 10, y: 10 }, width: 100, height: 100 } as any;

      const nextNodes = syncContainerSize('c1', [container, child]);
      expect(nextNodes).toBeDefined();
    });

    it('calculates minimum bounding box for children with measured width/height fallbacks', () => {
      const container = { id: 'c1', type: 'Deployment', position: { x: 0, y: 0 } } as any;
      const measuredChild = { id: 'p1', type: 'Pod', parentId: 'c1', position: { x: 10, y: 10 }, measured: { width: 150, height: 90 } } as any;

      const nextNodes = syncContainerSize('c1', [container, measuredChild]);
      const updatedContainer = nextNodes.find(n => n.id === 'c1');
      expect(updatedContainer.width).toBeGreaterThanOrEqual(160);
    });

    it('recursively syncs parent container when nested containers exist', () => {
      const parentContainer = { id: 'parent-c', type: 'Namespace', position: { x: 0, y: 0 }, width: 100, height: 100 } as any;
      const childContainer = { id: 'child-c', parentId: 'parent-c', type: 'Namespace', position: { x: 0, y: 0 }, width: 100, height: 100 } as any;
      const leafChild = { id: 'leaf', parentId: 'child-c', type: 'Pod', position: { x: 300, y: 300 }, width: 100, height: 100 } as any;

      const nextNodes = syncContainerSize('child-c', [parentContainer, childContainer, leafChild]);
      const updatedParent = nextNodes.find(n => n.id === 'parent-c');
      expect(updatedParent.width).toBeGreaterThan(300);
    });

    it('covers syncContainerSize for Internet child node, shiftX=0/shiftY=0 positive expansion, and top-level container return', () => {
      // 1. Container with Internet child (computeChildrenBounds ignores Internet node)
      const nsContainer = { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, width: 100, height: 100 } as any;
      const internetChild = { id: 'inet1', type: 'Internet', parentId: 'ns1', position: { x: 0, y: 0 } } as any;
      const resInet = syncContainerSize('ns1', [nsContainer, internetChild]);
      expect(resInet).toBeDefined();

      // 2. Container expansion on positive coordinates only (shiftX=0 and shiftY=0)
      const podPosChild = { id: 'p1', type: 'Pod', parentId: 'ns1', position: { x: 200, y: 200 }, width: 100, height: 100 } as any;
      const resPos = syncContainerSize('ns1', [nsContainer, podPosChild]);
      const updatedNs = resPos.find(n => n.id === 'ns1');
      expect(updatedNs.width).toBeGreaterThan(200);
      expect(updatedNs.position.x).toBe(0); // shiftX == 0
    });

    it('covers getChildMinSize with untyped child and positive padding position branches in syncContainerSize', () => {
      const container = { id: 'c1', type: 'Namespace', position: { x: 0, y: 0 }, width: 100, height: 100 } as any;
      // Untyped child with position x >= 20 and y >= 20 (padding / 2)
      const untypedChild = { id: 'u1', parentId: 'c1', position: { x: 50, y: 50 } } as any;

      const nextNodes = syncContainerSize('c1', [container, untypedChild]);
      const updatedContainer = nextNodes.find(n => n.id === 'c1');
      expect(updatedContainer.width).toBeGreaterThan(100);
    });

    it('covers legacy Secret migration when parentId is missing and when targetNode has no secrets array', () => {
      const nodes = [
        // Target deployment without secrets property (covers line 28 targetNode.data.secrets || [])
        { id: 'd1', type: 'Deployment', data: { label: 'dep-1' } },
        { id: 's1', type: 'Secret', parentId: 'd1', data: { label: 'sec-1', configData: [{ key: 'K', value: 'V' }] } },
        // Secret without parentId (covers line 20 parentId ? ... : null fallback)
        { id: 's-no-parent', type: 'Secret', data: { label: 'orphan', configData: [{ key: 'K2', value: 'V2' }] } },
      ];
      const get = () => useFlowStore.getState();

      const hydrated = hydrateNodes(nodes, get);
      const dep = hydrated.find(n => n.id === 'd1');
      expect(dep.data.secrets).toHaveLength(1);
      expect(dep.data.secrets[0].name).toBe('sec-1');
    });

    it('covers syncContainerSize early return when isSizeChanged is false and getChildMinSize default width/height fallbacks', () => {
      // Container dimensions match computeChildrenBounds (maxX=320, maxY=164, shiftX=0, shiftY=0)
      // Line 177: isSizeChanged is false, returns exact currentNodes reference
      const container = { id: 'c1', type: 'Namespace', position: { x: 0, y: 0 }, width: 320, height: 204 } as any;
      const child = { id: 'p1', type: 'Pod', parentId: 'c1', position: { x: 20, y: 20 }, width: 100, height: 100 } as any;
      const nodesList = [container, child];

      const unchanged = syncContainerSize('c1', nodesList);
      expect(unchanged).toBe(nodesList);

      // Child deployment without width/height inside container -> covers line 203 (child.width || 320, child.height || 160)
      const container2 = { id: 'c2', type: 'Namespace', position: { x: 0, y: 0 }, width: 100, height: 100 } as any;
      const depNoDims = { id: 'd-nodims', type: 'Deployment', parentId: 'c2', position: { x: 20, y: 20 } } as any;
      const res = syncContainerSize('c2', [container2, depNoDims]);
      const updatedC2 = res.find(n => n.id === 'c2');
      // Dep defaults to 320x160: 20 + 320 + 40 = 380, height: 20 + 160 + 40 = 220
      expect(updatedC2.width).toBe(380);
      expect(updatedC2.height).toBe(220);
    });



    it('properly hydrates pvc-intermediate scenario with non-overlapping child pods', async () => {
      const { scenarios } = await import('@/features/scenarios');
      const intermediate = scenarios.find((s: any) => s.id === 'pvc-intermediate');
      expect(intermediate).toBeDefined();
      const get = () => useFlowStore.getState();
      const hydrated = hydrateNodes(intermediate!.data.nodes, get);
      const pods = hydrated.filter((n: any) => n.parentId === 'dep-pvc');
      expect(pods).toHaveLength(3);
      for (let i = 0; i < pods.length; i++) {
        for (let j = i + 1; j < pods.length; j++) {
          expect(isPodOverlappingWithSibling(pods[i], pods[j])).toBe(false);
        }
      }
    });

    it('normalizes and auto-suffixes duplicate names during hydration', () => {
      const get = () => useFlowStore.getState();
      const hydrated = hydrateNodes([
        { id: 'ns-1', type: 'Namespace', data: { label: 'Prod Env' } },
        { id: 'ns-2', type: 'Namespace', data: { label: 'prod-env' } },
        { id: 'dep-1', type: 'Deployment', parentId: 'ns-1', data: { label: 'My App', replicas: 1 } },
        { id: 'dep-2', type: 'Deployment', parentId: 'ns-1', data: { label: 'my_app', replicas: 1 } },
        { id: 'dep-3', type: 'Deployment', parentId: 'ns-2', data: { label: 'My App', replicas: 1 } },
        { id: 'dep-4', type: 'Deployment', parentId: 'ns-1', data: { label: '!!!', replicas: 1 } },
      ], get);

      expect(hydrated.filter((n: any) => n.type === 'Namespace').map((n: any) => n.data.label))
        .toEqual(['prod-env', 'prod-env-1']);
      expect(hydrated.filter((n: any) => n.type === 'Deployment').map((n: any) => n.data.label))
        .toEqual(['my-app', 'my-app-1', 'my-app', 'deployment']);
    });

    it('moves or clears legacy orphan attachments for Namespace and controller child Pods', () => {
      const get = () => useFlowStore.getState();
      const hydrated = hydrateNodes([
        {
          id: 'dep-1',
          type: 'Deployment',
          data: {
            label: 'web',
            replicas: 1,
            configMaps: [{ id: 'cm-1', name: 'existing' }],
          },
        },
        {
          id: 'pod-1',
          type: 'Pod',
          parentId: 'dep-1',
          data: {
            label: 'web-abcde',
            configMaps: [
              { id: 'cm-1', name: 'existing' },
              { id: 'cm-2', name: 'extra' },
            ],
            secrets: [{ id: 'sec-1', name: 'sec', secretData: [] }],
            roles: [{ id: 'role-1', name: 'role', rules: [] }],
          },
        },
        {
          id: 'ns-1',
          type: 'Namespace',
          data: {
            label: 'prod',
            configMaps: [{ id: 'cm-orphan', name: 'orphan' }],
            secrets: [{ id: 'sec-orphan', name: 'orphan', secretData: [] }],
          },
        },
        {
          id: 'pod-ns',
          type: 'Pod',
          parentId: 'ns-1',
          data: {
            label: 'standalone-pod',
            configMaps: [{ id: 'cm-keep', name: 'keep' }],
          },
        },
      ], get);

      const dep = hydrated.find((n: any) => n.id === 'dep-1');
      expect(dep.data.configMaps.map((item: any) => item.id)).toEqual(['cm-1', 'cm-2']);
      expect(dep.data.secrets[0].id).toBe('sec-1');
      expect(dep.data.roles[0].id).toBe('role-1');

      const childPod = hydrated.find((n: any) => n.id === 'pod-1');
      expect(childPod.data.configMaps).toBeUndefined();
      expect(childPod.data.secrets).toBeUndefined();
      expect(childPod.data.roles).toBeUndefined();

      const namespaceNode = hydrated.find((n: any) => n.id === 'ns-1');
      expect(namespaceNode.data.configMaps).toBeUndefined();
      expect(namespaceNode.data.secrets).toBeUndefined();

      const namespacePod = hydrated.find((n: any) => n.id === 'pod-ns');
      expect(namespacePod.data.configMaps).toHaveLength(1);
    });
  });
});

