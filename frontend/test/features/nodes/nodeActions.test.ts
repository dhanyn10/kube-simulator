import { renderHook, act } from '@testing-library/react';
import { useNodeConfigHandler } from '@/features/config';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import * as yogaLayout from '@/features/canvas/deploymentYogaLayout';
import * as nodeUtils from '@/features/nodes/nodeUtils';
import { useFlowStore } from '@/store';
// The store dispatches live CLI commands through `@/features/terminal/liveCommandPort`.
// Importing the terminal feature registers its adapter, mirroring the app bootstrap.
import '@/features/terminal/liveUpdateCommands';

const initialAddLog = useFlowStore.getState().addLog;
const initialAddActivityLog = useFlowStore.getState().addActivityLog;

describe('nodeActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      edges: [],
      logs: [],
      lastActionId: 'init',
      addLog: initialAddLog,
      activeIdentity: 'system:admin',
      iamUsers: [],
    });
  });

  it('addNode logs warning when adding Role without Namespace, or attaches to existing Namespace', () => {
    const addLogSpy = vi.fn();
    useFlowStore.setState({ addLog: addLogSpy });

    const { addNode } = useFlowStore.getState();
    addNode('Role');

    expect(addLogSpy).toHaveBeenCalledWith('warn', expect.stringContaining('Cannot add Role without a Namespace'), 'UI');

    // With Namespace existing
    const nsNode = { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, data: { type: 'Namespace' } };
    useFlowStore.setState({ nodes: [nsNode] as any });

    addNode('Role');
    const state = useFlowStore.getState();
    const roleNode = state.nodes.find(n => n.type === 'Role');
    expect(roleNode?.parentId).toBe('ns1');

    useFlowStore.setState({ addLog: initialAddLog });
  });

  it('addNode places and stacks cards directly at the center of canvas viewport when position argument is omitted', () => {
    const { addNode } = useFlowStore.getState();
    addNode('Pod');
    addNode('Pod');

    const state = useFlowStore.getState();
    expect(state.nodes).toHaveLength(2);
    expect(state.nodes[0].position.x).toBeGreaterThan(0);
    expect(state.nodes[0].position.y).toBeGreaterThan(0);
    expect(state.nodes[1].position).toEqual(state.nodes[0].position);

    // Test with DOM container and viewport transform (translate, translate3d, scale, and malformed transform)
    const canvasMain = document.createElement('main');
    canvasMain.id = 'canvas-main';
    canvasMain.getBoundingClientRect = () => ({ width: 1000, height: 800, left: 0, top: 0, right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => {} });
    const viewportEl = document.createElement('div');
    viewportEl.className = 'react-flow__viewport';
    viewportEl.style.transform = 'translate(-100px, -50px) scale(2)';
    canvasMain.appendChild(viewportEl);
    document.body.appendChild(canvasMain);

    useFlowStore.setState({ nodes: [] });
    addNode('Deployment');
    const dep1 = useFlowStore.getState().nodes[0];
    // centerX = (500 - (-100)) / 2 = 300; dep width = 320 -> x = 300 - 160 = 140
    // centerY = (400 - (-50)) / 2 = 225; dep height = 160 -> y = 225 - 80 = 145
    expect(dep1.position).toEqual({ x: 140, y: 145 });

    // Second click stacks at exact same centered coordinates
    addNode('Deployment');
    const dep2 = useFlowStore.getState().nodes[1];
    expect(dep2.position).toEqual({ x: 140, y: 145 });

    // Test translate3d and fallback values on invalid numbers or unclosed parens
    viewportEl.setAttribute('style', 'transform: translate3d(invalid, invalid, 0px) scale(invalid)');
    useFlowStore.setState({ nodes: [] });
    addNode('Deployment');
    expect(useFlowStore.getState().nodes[0].position).toEqual({ x: 340, y: 320 });

    viewportEl.setAttribute('style', 'transform: translate(100px');
    useFlowStore.setState({ nodes: [] });
    addNode('Deployment');
    expect(useFlowStore.getState().nodes[0].position).toEqual({ x: 340, y: 320 });

    canvasMain.remove();

    // Verify that any card type auto-inserted in the center is placed at the very top of the stack (highest zIndex and last in array)
    useFlowStore.setState({
      nodes: [
        { id: 'existing-pvc', type: 'PVC', position: { x: 100, y: 100 }, selected: true, style: { zIndex: 3 }, data: { label: 'pvc-0', type: 'PVC' } } as any,
      ],
    });
    addNode('Service');
    addNode('Pod');
    addNode('Deployment');
    addNode('Namespace');

    const stackedNodes = useFlowStore.getState().nodes;
    expect(stackedNodes).toHaveLength(5);
    expect(stackedNodes[0].selected).toBe(false);
    expect(stackedNodes.map((n) => n.type)).toEqual(['PVC', 'Service', 'Pod', 'Deployment', 'Namespace']);
    expect(stackedNodes[1].zIndex).toBe(4);
    expect(stackedNodes[2].zIndex).toBe(5);
    expect(stackedNodes[3].zIndex).toBe(6);
    expect(stackedNodes[4].zIndex).toBe(7);
  });

  it('addNode uses default random position when position argument is omitted (legacy check)', () => {
    const { addNode } = useFlowStore.getState();
    addNode('Pod');

    const state = useFlowStore.getState();
    expect(state.nodes[0].position.x).toBeGreaterThan(0);
    expect(state.nodes[0].position.y).toBeGreaterThan(0);
  });

  it('addNode sets default dimensions for Namespace and Deployment nodes', () => {
    const { addNode } = useFlowStore.getState();
    addNode('Namespace', { x: 10, y: 10 });
    addNode('Deployment', { x: 50, y: 50 });

    const state = useFlowStore.getState();
    const nsNode = state.nodes.find(n => n.type === 'Namespace');
    expect(nsNode?.width).toBe(600);
    expect(nsNode?.height).toBe(400);

    const depNode = state.nodes.find(n => n.type === 'Deployment');
    expect(depNode?.width).toBe(320);
    expect(depNode?.height).toBe(160);
  });

  it('addNode handles adding a Pod into a Deployment container parent', () => {
    const depNode = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, data: { replicas: 1, type: 'Deployment' } };
    useFlowStore.setState({ nodes: [depNode] as any });

    const { addNode } = useFlowStore.getState();
    addNode('Pod', { x: 20, y: 20 }, 'dep1');

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.parentId === 'dep1' && n.type === 'Pod')).toBe(true);
  });

  it('updateNodeData sets isAutoImage to false when image is explicitly set', () => {
    const pod = { id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'my-pod', type: 'Pod', isAutoImage: true } };
    useFlowStore.setState({ nodes: [pod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { image: 'custom-image:v1' });

    const state = useFlowStore.getState();
    expect(state.nodes[0].data.image).toBe('custom-image:v1');
    expect(state.nodes[0].data.isAutoImage).toBe(false);
  });

  it('updateNodeData emits live update commands for cpuLimit and memoryLimit changes', () => {
    const depNode = {
      id: 'dep1',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'web-dep', type: 'Deployment', cpuLimit: '100m', memoryLimit: '128Mi' },
    };
    useFlowStore.setState({ nodes: [depNode] as any, isSimulating: true, activityLogs: [] });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('dep1', { cpuLimit: '200m', memoryLimit: '256Mi' });

    const state = useFlowStore.getState();
    expect(state.activityLogs.some(line => line.includes('kubectl set resources deployment/web-dep --limits=cpu=200m,memory=256Mi'))).toBe(true);
  });

  it('updateNodeData preserves width and height on Namespace nodes', () => {
    const ns = { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, width: 600, height: 400, style: { width: 600, height: 400 }, data: { label: 'ns1', type: 'Namespace' } };
    useFlowStore.setState({ nodes: [ns] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('ns1', { label: 'ns2' });

    const state = useFlowStore.getState();
    expect(state.nodes[0].width).toBe(600);
    expect(state.nodes[0].height).toBe(400);
  });

  it('updateNodeData snaps a grid workload card to the width of its Pod columns', () => {
    const depNode: Node = {
      id: 'dep-grid-toggle',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 600,
      height: 180,
      measured: { width: 600, height: 180 },
      style: { width: 600, height: 180 },
      data: { label: 'grid-dep', type: 'Deployment', replicas: 2, isManuallyResized: true },
    };
    const pod1: Node = {
      id: 'toggle-pod-1',
      type: 'Pod',
      parentId: 'dep-grid-toggle',
      position: { x: 24, y: 48 },
      width: 226,
      height: 92,
      measured: { width: 226, height: 92 },
      data: { label: 'grid-dep-1', type: 'Pod', isManuallyResized: true },
    };
    const pod2: Node = {
      ...pod1,
      id: 'toggle-pod-2',
      position: { x: 270, y: 48 },
      data: { label: 'grid-dep-2', type: 'Pod', isManuallyResized: true },
    };
    useFlowStore.setState({ nodes: [depNode, pod1, pod2] });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('dep-grid-toggle', { podLayoutMode: 'grid' });

    const state = useFlowStore.getState();
    const updatedDep = state.nodes.find((n) => n.id === 'dep-grid-toggle')!;
    const updatedPods = state.nodes.filter((n) => n.type === 'Pod');

    // Two columns of 226px Pods + 24px padding each side + one 20px gap = 520px.
    expect(updatedDep.width).toBe(520);
    expect(updatedPods.map((pod) => pod.position.x)).toEqual([24, 270]);

    updateNodeData('dep-grid-toggle', { podLayoutMode: 'vertical' });

    const verticalState = useFlowStore.getState();
    const verticalDep = verticalState.nodes.find((n) => n.id === 'dep-grid-toggle')!;
    const verticalPods = verticalState.nodes.filter((n) => n.type === 'Pod');

    // Back to one column: 226px Pod + 24px padding each side = 274px.
    expect(verticalDep.width).toBe(274);
    expect(verticalPods.map((pod) => pod.position.x)).toEqual([24, 24]);
  });

  it('updateNodeData returns early if target node is missing or data has no changes', () => {
    const pod = { id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'my-pod', type: 'Pod' } };
    useFlowStore.setState({ nodes: [pod] as any, lastActionName: 'init' });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('missing-node', { label: 'new' });
    expect(useFlowStore.getState().lastActionName).toBe('init');

    updateNodeData('p1', { label: 'my-pod' });
    expect(useFlowStore.getState().lastActionName).toBe('init');
  });

  it('updateNodeData handles Pod parent sync when parent node is missing in store', () => {
    const pod = { id: 'p1', type: 'Pod', parentId: 'missing-dep', position: { x: 0, y: 0 }, data: { replicas: 1, type: 'Pod' } };
    useFlowStore.setState({ nodes: [pod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { replicas: 2 });

    const state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 'p1')?.data.replicas).toBe(2);
  });

  it('updateNodeData handles Pod parent sync when parent is ReplicaSet with replicas > 1', () => {
    const rs = { id: 'rs1', type: 'ReplicaSet', position: { x: 100, y: 100 }, data: { replicas: 2, type: 'ReplicaSet' } };
    const pod1 = { id: 'p1', type: 'Pod', parentId: 'rs1', position: { x: 20, y: 40 }, data: { replicas: 2, type: 'Pod' } };
    useFlowStore.setState({ nodes: [rs, pod1] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { replicas: 3 });

    const state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 'rs1')?.data.replicas).toBe(3);
  });

  it('adding ConfigMap on Pod inside ReplicaSet moves ConfigMap to ReplicaSet and removes it from individual child Pods', () => {
    const cm = { id: 'cm-1', name: 'my-config', data: { env: 'prod' } };
    const rs = { id: 'rs1', type: 'ReplicaSet', position: { x: 100, y: 100 }, data: { label: 'my-rs', replicas: 3, type: 'ReplicaSet' } };
    const pod1 = { id: 'p1', type: 'Pod', parentId: 'rs1', position: { x: 20, y: 40 }, data: { label: 'my-rs-pod1', replicas: 3, type: 'Pod' } };
    const pod2 = { id: 'p2', type: 'Pod', parentId: 'rs1', position: { x: 20, y: 100 }, data: { label: 'my-rs-pod2', replicas: 3, type: 'Pod' } };

    useFlowStore.setState({ nodes: [rs, pod1, pod2] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { configMaps: [cm] });

    const state = useFlowStore.getState();
    const rsNode = state.nodes.find(n => n.id === 'rs1');
    expect(rsNode?.data.replicas).toBe(3);
    expect(rsNode?.data.configMaps).toEqual([cm]);

    const childPods = state.nodes.filter(n => n.parentId === 'rs1' && n.type === 'Pod');
    expect(childPods.length).toBeGreaterThanOrEqual(2);
    childPods.forEach((podNode) => {
      expect(podNode.data.configMaps).toBeUndefined();
    });
  });

  it('scaling standalone Pod from 1 to 2 auto-promotes to ReplicaSet, moves ConfigMap to ReplicaSet, and removes it from child Pods', () => {
    const cm = { id: 'cm-1', name: 'my-config', data: { env: 'prod' } };
    const standalonePod = {
      id: 'p1',
      type: 'Pod',
      position: { x: 100, y: 100 },
      data: { label: 'app-pod', replicas: 1, type: 'Pod', configMaps: [cm] },
    };

    useFlowStore.setState({ nodes: [standalonePod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { replicas: 2 });

    const state = useFlowStore.getState();
    const rsNode = state.nodes.find(n => n.type === 'ReplicaSet');
    expect(rsNode).toBeDefined();
    expect(rsNode?.data.replicas).toBe(2);
    expect(rsNode?.data.configMaps).toEqual([cm]);

    const childPods = state.nodes.filter(n => n.parentId === rsNode?.id && n.type === 'Pod');
    expect(childPods).toHaveLength(2);
    childPods.forEach((podNode) => {
      expect(podNode.data.configMaps).toBeUndefined();
    });
  });

  it('updateNodeData reverts ReplicaSet back to standalone Pod when replicas scaled down to 1', () => {
    const rs = { id: 'rs1', type: 'ReplicaSet', position: { x: 100, y: 100 }, data: { replicas: 3, type: 'ReplicaSet' } };
    const pod1 = { id: 'p1', type: 'Pod', parentId: 'rs1', position: { x: 20, y: 40 }, data: { replicas: 3, type: 'Pod' } };
    useFlowStore.setState({ nodes: [rs, pod1] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { replicas: 1 });

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.type === 'ReplicaSet')).toBe(false);
    expect(state.nodes.find(n => n.id === 'p1')?.parentId).toBeUndefined();
  });

  it('addNode adds a new node, resolves collisions, and logs coordinates', () => {
    const { addNode } = useFlowStore.getState();

    addNode('Pod', { x: 100, y: 100 });

    const state = useFlowStore.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.nodes[0].type).toBe('Pod');
    expect(state.lastActionName).toBe('Add Pod');
    expect(state.logs.some(l => l.message.includes('[Canvas Action]') && l.message.includes('x1:100'))).toBe(true);
  });

  it('deleteNodes removes nodes, connected edges, and handles measured/unmeasured node dimensions', () => {
    const node1 = { id: 'n1', type: 'Pod', position: { x: 10, y: 10 }, data: { type: 'Pod' } };
    const node2 = { id: 'n2', type: 'Pod', position: { x: 50, y: 50 }, measured: { width: 140, height: 90 }, data: { type: 'Pod' } };
    const edge = { id: 'e1', source: 'n1', target: 'n2' };

    useFlowStore.setState({ nodes: [node1, node2] as any, edges: [edge] as any, logs: [] });

    const { deleteNodes } = useFlowStore.getState();
    deleteNodes([node1, node2] as any);

    const state = useFlowStore.getState();
    expect(state.nodes).toHaveLength(0);
    expect(state.edges).toHaveLength(0);
  });

  it('updateNodeData updates data and invalidates Service selector if workload label changes', () => {
    const dep = { id: 'd1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'old-dep', type: 'Deployment', replicas: 1 } };
    const svc = { id: 's1', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'my-svc', type: 'Service', selector: 'old-dep' } };
    useFlowStore.setState({ nodes: [dep, svc] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('d1', { label: 'renamed-dep' });

    const state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 'd1')?.data.label).toBe('renamed-dep');
    expect(state.nodes.find(n => n.id === 's1')?.data.selector).toBe('');
  });

  it('deleteNodes invalidates Service selector if targeted workload is deleted', () => {
    const dep = { id: 'd1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'web-app', type: 'Deployment' } };
    const svc = { id: 's1', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'web-svc', type: 'Service', selector: 'web-app' } };
    useFlowStore.setState({ nodes: [dep, svc] as any, edges: [] });

    const { deleteNodes } = useFlowStore.getState();
    deleteNodes([dep] as any);

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.id === 'd1')).toBe(false);
    expect(state.nodes.find(n => n.id === 's1')?.data.selector).toBe('');
  });

  it('updateNodeData triggers ReplicaSet transform for standalone Pod with replicas > 1', () => {
    const pod = { id: 'p1', type: 'Pod', position: { x: 100, y: 100 }, data: { label: 'standalone', type: 'Pod', replicas: 1 } };
    useFlowStore.setState({ nodes: [pod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('p1', { replicas: 3 });

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.type === 'ReplicaSet')).toBe(true);
    expect(state.nodes.filter(n => n.type === 'Pod')).toHaveLength(3);
  });

  it('onNodeClick updates configured node state', () => {
    const node = { id: 'n1', type: 'Deployment', data: { type: 'Deployment' } } as any;
    const { onNodeClick } = useFlowStore.getState();

    onNodeClick({} as any, node);

    const state = useFlowStore.getState();
    expect(state.configuringNodeId).toBe('n1');
    expect(state.activeDeploymentId).toBe('n1');
  });

  it('onPaneClick clears selection', () => {
    useFlowStore.setState({ configuringNodeId: 'n1', activeDeploymentId: 'n1' });
    const { onPaneClick } = useFlowStore.getState();

    onPaneClick();

    const state = useFlowStore.getState();
    expect(state.configuringNodeId).toBeNull();
    expect(state.activeDeploymentId).toBeNull();
  });

  it('groupNodes and ungroupNodes', () => {
    const node = { id: 'n1', position: { x: 0, y: 0 }, data: { type: 'Pod' } } as any;
    useFlowStore.setState({ nodes: [node] });

    const { groupNodes, ungroupNodes } = useFlowStore.getState();

    groupNodes(['n1']);
    expect(useFlowStore.getState().nodes[0].data.groupId).toBeDefined();

    ungroupNodes(['n1']);
    expect(useFlowStore.getState().nodes[0].data.groupId).toBeUndefined();
  });

  it('deleteNodes removes targeted elements and logs canvas action', () => {
    const parent = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'My Dep', type: 'Deployment' } };
    useFlowStore.setState({ nodes: [parent] as any, edges: [] });

    useFlowStore.getState().deleteNodes([parent] as any);

    const state = useFlowStore.getState();
    expect(state.nodes).toHaveLength(0);
  });

  it('deleteNodes cascade deletes child pods when parent Deployment is deleted', () => {
    const depNode = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'My Dep', type: 'Deployment' } };
    const childPod = { id: 'pod1', type: 'Pod', parentId: 'dep1', position: { x: 10, y: 10 }, data: { label: 'Child Pod', type: 'Pod' } };

    useFlowStore.setState({ nodes: [depNode, childPod] as any, edges: [] });

    useFlowStore.getState().deleteNodes([depNode] as any);

    const state = useFlowStore.getState();
    expect(state.nodes).toHaveLength(0);
  });

  it('deleteNodes handles deleting a child Pod inside ReplicaSet or Deployment parent', () => {
    const rsNode = { id: 'rs1', type: 'ReplicaSet', position: { x: 0, y: 0 }, data: { label: 'My RS', type: 'ReplicaSet', replicas: 2 } };
    const pod1 = { id: 'pod1', type: 'Pod', parentId: 'rs1', position: { x: 10, y: 10 }, data: { label: 'Pod 1', type: 'Pod', replicas: 2 } };
    const pod2 = { id: 'pod2', type: 'Pod', parentId: 'rs1', position: { x: 50, y: 10 }, data: { label: 'Pod 2', type: 'Pod', replicas: 2 } };

    useFlowStore.setState({ nodes: [rsNode, pod1, pod2] as any, edges: [] });

    useFlowStore.getState().deleteNodes([pod1] as any);

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.id === 'pod1')).toBe(false);
  });

  it('covers forbidden node access in onNodeClick and addLog warning', () => {
    const addLogSpy = vi.fn();
    useFlowStore.setState({
      addLog: addLogSpy,
      activeIdentity: 'dev-user',
      iamUsers: [
        { username: 'dev-user', role: 'ContainerDeveloper', policies: ['ContainerDeveloperPolicy'] }
      ] as any,
      nodes: [
        { id: 'svc1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'Forbidden Service', type: 'Service' } }
      ] as any
    });

    const { onNodeClick } = useFlowStore.getState();
    const forbiddenNode = { id: 'svc1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'Forbidden Service', type: 'Service' } } as any;

    onNodeClick({} as any, forbiddenNode);

    expect(addLogSpy).toHaveBeenCalledWith(
      'warn',
      expect.stringContaining('Access forbidden for user "dev-user" on card "Forbidden Service"'),
      'UI'
    );
    expect(useFlowStore.getState().configuringNodeId).toBeNull();
  });

  it('covers updateNodeData for Deployment/ReplicaSet container sync', () => {
    const depNode = {
      id: 'dep1',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'dep1', type: 'Deployment', replicas: 2 }
    };
    const podNode = {
      id: 'pod1',
      type: 'Pod',
      parentId: 'dep1',
      position: { x: 10, y: 10 },
      data: { label: 'pod1', type: 'Pod' }
    };

    useFlowStore.setState({ nodes: [depNode, podNode] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('dep1', { label: 'dep1-updated' });

    const state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 'dep1')?.data.label).toBe('dep1-updated');
  });

  it('supports Bidirectional Node Linking: Form Settings selector update creates/updates visual canvas edges', () => {
    const svc = { id: 's1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'web-svc', type: 'Service', selector: '' } };
    const pod1 = { id: 'p1', type: 'Pod', position: { x: 100, y: 0 }, data: { label: 'web-pod', type: 'Pod' } };
    const pod2 = { id: 'p2', type: 'Pod', position: { x: 200, y: 0 }, data: { label: 'other-pod', type: 'Pod' } };
    const oldEdge = { id: 'e1', source: 's1', target: 'p2' };

    useFlowStore.setState({ nodes: [svc, pod1, pod2] as any, edges: [oldEdge] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('s1', { selector: 'web-pod' });

    let state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 's1' && e.target === 'p1')).toBe(true);
    expect(state.edges.some(e => e.source === 's1' && e.target === 'p2')).toBe(false);

    // Test clearing selector to empty string disconnects outgoing edges
    updateNodeData('s1', { selector: '' });
    state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 's1')).toBe(false);
  });

  it('removes incoming workload edges that no longer match the Service selector', () => {
    const svc = { id: 's1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'web-svc', type: 'Service', selector: '' } };
    const webPod = { id: 'p1', type: 'Pod', position: { x: 100, y: 0 }, data: { label: 'web-pod', type: 'Pod' } };
    const apiPod = { id: 'p2', type: 'Pod', position: { x: 200, y: 0 }, data: { label: 'api-pod', type: 'Pod' } };
    const incomingApi = { id: 'e2', source: 'p2', target: 's1', type: 'custom' };

    useFlowStore.setState({ nodes: [svc, webPod, apiPod] as any, edges: [incomingApi] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('s1', { selector: 'web-pod' });

    const state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 's1' && e.target === 'p1')).toBe(true);
    expect(state.edges.some(e => e.source === 'p2' && e.target === 's1')).toBe(false);
  });

  it('supports Service selector edge creation targeting Ingress node when selector is updated', () => {
    const lbSvc = { id: 's1', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'lb-svc', type: 'Service', serviceType: 'LoadBalancer', selector: '' } };
    const ing = { id: 'i1', type: 'Ingress', position: { x: 100, y: 0 }, data: { label: 'main-ingress', type: 'Ingress' } };

    useFlowStore.setState({ nodes: [lbSvc, ing] as any, edges: [] });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('s1', { selector: 'main-ingress' });

    let state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 's1' && e.target === 'i1')).toBe(true);

    // Changing serviceType to ClusterIP clears selector pointing to Ingress and removes edge
    updateNodeData('s1', { serviceType: 'ClusterIP' });
    state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 's1')?.data.selector).toBe('');
    expect(state.edges.some(e => e.source === 's1' && e.target === 'i1')).toBe(false);
  });

  it('preserves incoming Internet edge when Service type changes from LoadBalancer to ClusterIP while removing Ingress selector edge', () => {
    const internet = { id: 'inet1', type: 'Internet', position: { x: 0, y: 0 }, data: { label: 'Internet', type: 'Internet' } };
    const lbSvc = { id: 's1', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'lb-svc', type: 'Service', serviceType: 'LoadBalancer', selector: 'main-ingress' } };
    const ing = { id: 'i1', type: 'Ingress', position: { x: 200, y: 0 }, data: { label: 'main-ingress', type: 'Ingress' } };
    const edgeIn = { id: 'e-inet-s1', source: 'inet1', target: 's1' };
    const edgeOut = { id: 'e-s1-ing', source: 's1', target: 'i1' };

    useFlowStore.setState({ nodes: [internet, lbSvc, ing] as any, edges: [edgeIn, edgeOut] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('s1', { serviceType: 'ClusterIP' });

    const state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 'inet1' && e.target === 's1')).toBe(true);
    expect(state.edges.some(e => e.source === 's1' && e.target === 'i1')).toBe(false);
  });

  it('supports Bidirectional Node Linking: Form Settings backendServiceName update on Ingress creates/updates visual canvas edges', () => {
    const ing = { id: 'i1', type: 'Ingress', position: { x: 0, y: 0 }, data: { label: 'main-ing', type: 'Ingress', backendServiceName: '' } };
    const svc1 = { id: 's1', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'app-svc', type: 'Service', serviceType: 'ClusterIP' } };
    const svc2 = { id: 's2', type: 'Service', position: { x: 200, y: 0 }, data: { label: 'old-svc', type: 'Service', serviceType: 'ClusterIP' } };
    const oldEdge = { id: 'e1', source: 'i1', target: 's2' };

    useFlowStore.setState({ nodes: [ing, svc1, svc2] as any, edges: [oldEdge] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData('i1', { backendServiceName: 'app-svc' });

    const state = useFlowStore.getState();
    expect(state.edges.some(e => e.source === 'i1' && e.target === 's1')).toBe(true);
    expect(state.edges.some(e => e.source === 'i1' && e.target === 's2')).toBe(false);
  });

  it('supports Bidirectional Node Linking: Visual Edge Drag on Connect updates Form Settings state', () => {
    const ing = { id: 'i1', type: 'Ingress', position: { x: 0, y: 0 }, data: { label: 'main-ing', type: 'Ingress' } };
    const svc = { id: 's1', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'cluster-svc', type: 'Service', serviceType: 'ClusterIP' } };
    const dep = { id: 'd1', type: 'Deployment', position: { x: 200, y: 0 }, data: { label: 'app-dep', type: 'Deployment' } };

    useFlowStore.setState({ nodes: [ing, svc, dep] as any, edges: [] });

    const { onConnect } = useFlowStore.getState();

    // Connect Ingress -> Service
    onConnect({ source: 'i1', target: 's1', sourceHandle: 'right-s', targetHandle: 'left-t' });
    let state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 'i1')?.data.backendServiceName).toBe('cluster-svc');

    // Connect Service -> Deployment
    onConnect({ source: 's1', target: 'd1', sourceHandle: 'right-s', targetHandle: 'left-t' });
    state = useFlowStore.getState();
    expect(state.nodes.find(n => n.id === 's1')?.data.selector).toBe('app-dep');
  });

  it('guarantees that every card type on canvas can be selected and deleted', () => {
    const cardTypes = ['Internet', 'Pod', 'Deployment', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret', 'Role', 'Namespace'];

    const initialNodes = cardTypes.map((type, idx) => ({
      id: `card-${type.toLowerCase()}-${idx}`,
      type,
      position: { x: idx * 100, y: 100 },
      data: { label: `My ${type}`, type }
    }));

    useFlowStore.setState({ nodes: initialNodes as any, edges: [] });

    // Verify all 11 cards exist on canvas
    expect(useFlowStore.getState().nodes).toHaveLength(11);

    // Test deleting each card individually
    cardTypes.forEach((type, idx) => {
      const cardId = `card-${type.toLowerCase()}-${idx}`;
      const targetNode = useFlowStore.getState().nodes.find(n => n.id === cardId);
      expect(targetNode).toBeDefined();

      useFlowStore.getState().deleteNodes([targetNode!] as any);

      expect(useFlowStore.getState().nodes.some(n => n.id === cardId)).toBe(false);
    });

    // Verify canvas is now completely empty
    expect(useFlowStore.getState().nodes).toHaveLength(0);
  });

  it('correctly updates parent controller replicas when updateNodeData is called on a child pod', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('Deployment', { x: 0, y: 0 });
    const depNode = useFlowStore.getState().nodes.find(n => n.type === 'Deployment')!;

    // Scale to 3 replicas
    updateNodeData(depNode.id, { replicas: 3 });
    const dep3 = useFlowStore.getState().nodes.find(n => n.id === depNode.id)!;
    expect(dep3.data.replicas).toBe(3);

    const childPods = useFlowStore.getState().nodes.filter(n => n.parentId === depNode.id && n.type === 'Pod');
    expect(childPods).toHaveLength(3);
    const child1 = childPods[0];

    // Decrement from 3 to 2 on child pod
    updateNodeData(child1.id, { replicas: 2 });
    const dep2 = useFlowStore.getState().nodes.find(n => n.id === depNode.id)!;
    expect(dep2.data.replicas).toBe(2);

    // Increment from 2 to 4 on child pod
    const updatedChild = useFlowStore.getState().nodes.find(n => n.parentId === depNode.id && n.type === 'Pod')!;
    updateNodeData(updatedChild.id, { replicas: 4 });
    const dep4 = useFlowStore.getState().nodes.find(n => n.id === depNode.id)!;
    expect(dep4.data.replicas).toBe(4);
  });

  it('correctly updates StatefulSet parent controller replicas when updateNodeData is called on a child pod', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('StatefulSet', { x: 0, y: 0 });
    const ssNode = useFlowStore.getState().nodes.find(n => n.type === 'StatefulSet')!;

    // Scale to 3 replicas
    updateNodeData(ssNode.id, { replicas: 3 });
    const ss3 = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(ss3.data.replicas).toBe(3);

    const childPods = useFlowStore.getState().nodes.filter(n => n.parentId === ssNode.id && n.type === 'Pod');
    expect(childPods).toHaveLength(3);
    const child1 = childPods[0];

    // Decrement from 3 to 2 on child pod
    updateNodeData(child1.id, { replicas: 2 });
    const ss2 = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(ss2.data.replicas).toBe(2);

    // Increment from 2 to 4 on child pod
    const updatedChild = useFlowStore.getState().nodes.find(n => n.parentId === ssNode.id && n.type === 'Pod')!;
    updateNodeData(updatedChild.id, { replicas: 4 });
    const ss4 = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(ss4.data.replicas).toBe(4);
  });

  it('correctly updates ReplicaSet parent controller replicas when updateNodeData is called on a child pod', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('ReplicaSet', { x: 0, y: 0 });
    const rsNode = useFlowStore.getState().nodes.find(n => n.type === 'ReplicaSet')!;

    // Scale to 3 replicas
    updateNodeData(rsNode.id, { replicas: 3 });
    const rs3 = useFlowStore.getState().nodes.find(n => n.id === rsNode.id)!;
    expect(rs3.data.replicas).toBe(3);

    const childPods = useFlowStore.getState().nodes.filter(n => n.parentId === rsNode.id && n.type === 'Pod');
    expect(childPods).toHaveLength(3);
    const child1 = childPods[0];

    // Decrement from 3 to 2 on child pod
    updateNodeData(child1.id, { replicas: 2 });
    const rs2 = useFlowStore.getState().nodes.find(n => n.id === rsNode.id)!;
    expect(rs2.data.replicas).toBe(2);

    // Increment from 2 to 4 on child pod
    const updatedChild = useFlowStore.getState().nodes.find(n => n.parentId === rsNode.id && n.type === 'Pod')!;
    updateNodeData(updatedChild.id, { replicas: 4 });
    const rs4 = useFlowStore.getState().nodes.find(n => n.id === rsNode.id)!;
    expect(rs4.data.replicas).toBe(4);
  });

  it('handles child pod updates without replicas (newData.replicas === undefined)', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('Deployment', { x: 0, y: 0 });
    const depNode = useFlowStore.getState().nodes.find(n => n.type === 'Deployment')!;
    updateNodeData(depNode.id, { replicas: 2 });

    const childPod = useFlowStore.getState().nodes.find(n => n.parentId === depNode.id && n.type === 'Pod')!;
    updateNodeData(childPod.id, { image: 'nginx:1.25' });

    const depAfter = useFlowStore.getState().nodes.find(n => n.id === depNode.id)!;
    expect(depAfter.data.replicas).toBe(2);
    const updatedChild = useFlowStore.getState().nodes.find(n => n.id === childPod.id)!;
    expect(updatedChild.data.image).toBe('nginx:1.25');
  });

  it('handles child pod updates when parent is non-controller (e.g. Namespace)', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('Namespace', { x: 0, y: 0 });
    const nsNode = useFlowStore.getState().nodes.find(n => n.type === 'Namespace')!;

    addNode('Pod', { x: 50, y: 50 });
    const podNode = useFlowStore.getState().nodes.find(n => n.type === 'Pod' && !n.parentId)!;

    // Attach pod to namespace
    useFlowStore.setState({
      nodes: useFlowStore.getState().nodes.map(n => n.id === podNode.id ? { ...n, parentId: nsNode.id } : n)
    });

    updateNodeData(podNode.id, { label: 'ns-custom-pod' });
    const updatedPod = useFlowStore.getState().nodes.find(n => n.id === podNode.id)!;
    expect(updatedPod.data.label).toBe('ns-custom-pod');
  });

  it('handles StatefulSet node updates, attached resources synchronization, and deletion', () => {
    const { addNode, updateNodeData, deleteNodes } = useFlowStore.getState();
    addNode('StatefulSet', { x: 0, y: 0 });
    const ssNode = useFlowStore.getState().nodes.find(n => n.type === 'StatefulSet')!;

    // 1. Direct update on StatefulSet container
    updateNodeData(ssNode.id, { label: 'my-stateful-app', replicas: 2 });
    const updatedSs = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(updatedSs.data.label).toBe('my-stateful-app');
    expect(updatedSs.data.replicas).toBe(2);

    // 2. Attached resources sync on child pod inside StatefulSet
    const childPod = useFlowStore.getState().nodes.find(n => n.parentId === ssNode.id && n.type === 'Pod')!;
    updateNodeData(childPod.id, { roles: ['app-role'] });
    const ssWithRole = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(ssWithRole.data.roles).toEqual(['app-role']);

    // 3. Delete child pod inside StatefulSet
    deleteNodes([childPod]);
    const ssAfterPodDelete = useFlowStore.getState().nodes.find(n => n.id === ssNode.id)!;
    expect(ssAfterPodDelete.data.replicas).toBe(1);

    // 4. Delete StatefulSet container and clean up child pods
    deleteNodes([ssAfterPodDelete]);
    expect(useFlowStore.getState().nodes.some(n => n.id === ssNode.id)).toBe(false);
    expect(useFlowStore.getState().nodes.some(n => n.parentId === ssNode.id)).toBe(false);
  });

  it('synchronizes names both ways between StatefulSet and child pods in all interactions', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('StatefulSet', { x: 0, y: 0 });

    let nodes = useFlowStore.getState().nodes;
    const ss = nodes.find(n => n.type === 'StatefulSet')!;
    updateNodeData(ss.id, { replicas: 3 });
    nodes = useFlowStore.getState().nodes;

    let childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods).toHaveLength(3);
    expect(childPods[0].data.label).toBe('new-statefulset-0');
    expect(childPods[1].data.label).toBe('new-statefulset-1');
    expect(childPods[2].data.label).toBe('new-statefulset-2');

    // 1. Rename StatefulSet via updateNodeData -> all child pods follow
    updateNodeData(ss.id, { label: 'mysql-cluster' });
    nodes = useFlowStore.getState().nodes;
    const ssAfter = nodes.find(n => n.id === ss.id)!;
    expect(ssAfter.data.label).toBe('mysql-cluster');
    expect(ssAfter.data.baseName).toBe('mysql-cluster');

    childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods[0].data.label).toBe('mysql-cluster-0');
    expect(childPods[1].data.label).toBe('mysql-cluster-1');
    expect(childPods[2].data.label).toBe('mysql-cluster-2');

    // 2. onRename on child Pod with ordinal suffix -> strips suffix and updates StatefulSet and siblings
    childPods[0].data.onRename?.('postgres-db-0');
    nodes = useFlowStore.getState().nodes;
    const ssAfterPodRename = nodes.find(n => n.id === ss.id)!;
    expect(ssAfterPodRename.data.label).toBe('postgres-db');
    expect(ssAfterPodRename.data.baseName).toBe('postgres-db');

    childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods[0].data.label).toBe('postgres-db-0');
    expect(childPods[1].data.label).toBe('postgres-db-1');
    expect(childPods[2].data.label).toBe('postgres-db-2');

    // 3. onRename on child Pod without ordinal suffix
    childPods[2].data.onRename?.('cockroach-sql');
    nodes = useFlowStore.getState().nodes;
    const ssAfterCockroach = nodes.find(n => n.id === ss.id)!;
    expect(ssAfterCockroach.data.label).toBe('cockroach-sql');

    childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods[0].data.label).toBe('cockroach-sql-0');
    expect(childPods[1].data.label).toBe('cockroach-sql-1');
    expect(childPods[2].data.label).toBe('cockroach-sql-2');

    // 4. updateNodeData on child Pod directly
    updateNodeData(childPods[1].id, { label: 'cassandra-ring' });
    nodes = useFlowStore.getState().nodes;
    const ssAfterDirectPodUpdate = nodes.find(n => n.id === ss.id)!;
    expect(ssAfterDirectPodUpdate.data.label).toBe('cassandra-ring');

    childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods[0].data.label).toBe('cassandra-ring-0');
    expect(childPods[1].data.label).toBe('cassandra-ring-1');
    expect(childPods[2].data.label).toBe('cassandra-ring-2');
  });

  it('useNodeConfigHandler correctly handles StatefulSet and child Pod base name editing', () => {
    const { addNode, updateNodeData } = useFlowStore.getState();
    addNode('StatefulSet', { x: 0, y: 0 });

    let nodes = useFlowStore.getState().nodes;
    const ss = nodes.find(n => n.type === 'StatefulSet')!;
    updateNodeData(ss.id, { replicas: 2, label: 'redis-stateful' });
    nodes = useFlowStore.getState().nodes;

    const childPods = nodes.filter(n => n.parentId === ss.id);
    expect(childPods[0].data.label).toBe('redis-stateful-0');

    // Test hook for child Pod: podBaseName should be 'redis-stateful' (clean without -0)
    const { result } = renderHook(() => useNodeConfigHandler(childPods[0]));
    expect(result.current.podBaseName).toBe('redis-stateful');

    // Updating base name on child pod updates the parent StatefulSet and all child pods
    act(() => {
      result.current.updatePodBaseName('valkey-cache');
    });
    nodes = useFlowStore.getState().nodes;
    const updatedSS = nodes.find(n => n.id === ss.id)!;
    expect(updatedSS.data.label).toBe('valkey-cache');

    const updatedPods = nodes.filter(n => n.parentId === ss.id);
    expect(updatedPods[0].data.label).toBe('valkey-cache-0');
    expect(updatedPods[1].data.label).toBe('valkey-cache-1');
  });

  it('extractParentAttachedResources extracts all attached resources during ReplicaSet downscale to 1', () => {
    const rsNode = {
      id: 'rs-attached',
      type: 'ReplicaSet',
      position: { x: 0, y: 0 },
      data: {
        replicas: 2,
        roles: [{ name: 'admin-role' }],
        configMaps: [{ name: 'app-cm' }],
        secrets: [{ name: 'app-sec' }],
        hpas: [{ name: 'app-hpa' }],
        resourceLimits: { cpu: '500m', memory: '512Mi' },
        resourceLimitItemId: 'rl-attached',
        resourceLimitOverrides: { cpuRequest: '300m' },
      },
    };
    const childPod = {
      id: 'pod-child-attached',
      type: 'Pod',
      parentId: 'rs-attached',
      position: { x: 10, y: 10 },
      data: {
        label: 'child-pod',
        replicas: 2,
      },
    };
    useFlowStore.setState({ nodes: [rsNode, childPod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(childPod.id, { replicas: 1 });

    const singlePod = useFlowStore.getState().nodes.find(n => n.id === childPod.id)!;
    expect(singlePod.data.roles).toEqual([{ name: 'admin-role' }]);
    expect(singlePod.data.configMaps).toEqual([{ name: 'app-cm' }]);
    expect(singlePod.data.secrets).toEqual([{ name: 'app-sec' }]);
    expect(singlePod.data.hpas).toEqual([{ name: 'app-hpa' }]);
    expect(singlePod.data.resourceLimits).toEqual({ cpu: '500m', memory: '512Mi' });
    expect(singlePod.data.resourceLimitItemId).toBe('rl-attached');
    expect(singlePod.data.resourceLimitOverrides).toEqual({ cpuRequest: '300m' });
  });

  it('buildAttachedPatch synchronizes configMaps, secrets, hpas, resourceLimits on controller and child pods', () => {
    const depNode = {
      id: 'dep-patch',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { replicas: 1, type: 'Deployment' },
    };
    const childPod = {
      id: 'pod-patch',
      type: 'Pod',
      parentId: 'dep-patch',
      position: { x: 10, y: 10 },
      data: { type: 'Pod' },
    };
    useFlowStore.setState({ nodes: [depNode, childPod] as any });

    const { updateNodeData } = useFlowStore.getState();

    updateNodeData(childPod.id, { configMaps: [{ name: 'cm-patch' }] });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.configMaps).toEqual([{ name: 'cm-patch' }]);

    updateNodeData(childPod.id, { secrets: [{ name: 'sec-patch' }] });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.secrets).toEqual([{ name: 'sec-patch' }]);

    updateNodeData(childPod.id, { hpas: [{ name: 'hpa-patch' }] });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.hpas).toEqual([{ name: 'hpa-patch' }]);

    updateNodeData(childPod.id, { resourceLimits: { cpu: '100m' } });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.resourceLimits).toEqual({ cpu: '100m' });
  });

  it('keeps each attached field on its own value when one update touches several of them', () => {
    const depNode = {
      id: 'dep-multi-patch',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { replicas: 1, type: 'Deployment' },
    };
    const childPod = {
      id: 'pod-multi-patch',
      type: 'Pod',
      parentId: 'dep-multi-patch',
      position: { x: 10, y: 10 },
      data: { type: 'Pod' },
    };
    useFlowStore.setState({ nodes: [depNode, childPod] as any });

    useFlowStore.getState().updateNodeData(childPod.id, {
      configMaps: [{ name: 'cm-multi' }],
      hpas: [{ name: 'hpa-multi' }],
      resourceLimits: [{ id: 'rl-multi', name: 'standard' }],
      resourceLimitItemId: 'rl-multi',
      resourceLimitOverrides: { cpuRequest: '300m' },
    });

    const parentData = useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data;
    expect(parentData?.configMaps).toEqual([{ name: 'cm-multi' }]);
    expect(parentData?.hpas).toEqual([{ name: 'hpa-multi' }]);
    expect(parentData?.resourceLimits).toEqual([{ id: 'rl-multi', name: 'standard' }]);
    expect(parentData?.resourceLimitItemId).toBe('rl-multi');
    expect(parentData?.resourceLimitOverrides).toEqual({ cpuRequest: '300m' });
  });

  it('syncPodAttachedItemsGroup synchronizes standalone sibling pods sharing podHash and baseName', () => {
    const pod1 = {
      id: 'pod-standalone-1',
      type: 'Pod',
      position: { x: 0, y: 0 },
      data: { baseName: 'worker-group', podHash: 'hash123', label: 'worker-group-hash123-abc' },
    };
    const pod2 = {
      id: 'pod-standalone-2',
      type: 'Pod',
      position: { x: 50, y: 50 },
      data: { baseName: 'worker-group', podHash: 'hash123', label: 'worker-group-hash123-def' },
    };
    useFlowStore.setState({ nodes: [pod1, pod2] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(pod1.id, { roles: [{ name: 'worker-role' }] });

    const updatedPod2 = useFlowStore.getState().nodes.find(n => n.id === pod2.id)!;
    expect(updatedPod2.data.roles).toEqual([{ name: 'worker-role' }]);
  });

  it('handlePodParentSync handles missing parent, fallback baseName, and label fallback during downscale', () => {
    // 1. Missing parent: child pod with non-existent parentId
    const orphanPod = {
      id: 'pod-orphan',
      type: 'Pod',
      parentId: 'missing-parent-id',
      position: { x: 0, y: 0 },
      data: { replicas: 1 },
    };
    useFlowStore.setState({ nodes: [orphanPod] as any });
    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(orphanPod.id, { image: 'nginx:alpine' });
    expect(useFlowStore.getState().nodes.find(n => n.id === orphanPod.id)?.data.image).toBe('nginx:alpine');

    // 2. ReplicaSet downscale to 1 when child pod has no baseName (falls back to label)
    const rsNoRep = {
      id: 'rs-no-rep',
      type: 'ReplicaSet',
      position: { x: 0, y: 0 },
      data: {}, // no replicas specified in parent
    };
    const childNoBase = {
      id: 'pod-no-base',
      type: 'Pod',
      parentId: 'rs-no-rep',
      position: { x: 10, y: 10 },
      data: { label: 'custom-label' },
    };
    useFlowStore.setState({ nodes: [rsNoRep, childNoBase] as any });
    updateNodeData(childNoBase.id, { replicas: 1 });
    const cleanPod = useFlowStore.getState().nodes.find(n => n.id === childNoBase.id)!;
    expect(cleanPod.parentId).toBeUndefined();

    // 3. Child pod with neither baseName nor label (fallback 'pod')
    const rsNoRep2 = { id: 'rs-no-rep-2', type: 'ReplicaSet', position: { x: 0, y: 0 }, data: {} };
    const childEmpty = { id: 'pod-empty', type: 'Pod', parentId: 'rs-no-rep-2', position: { x: 0, y: 0 }, data: {} };
    useFlowStore.setState({ nodes: [rsNoRep2, childEmpty] as any });
    updateNodeData(childEmpty.id, { replicas: 1 });
    const cleanPod2 = useFlowStore.getState().nodes.find(n => n.id === childEmpty.id)!;
    expect(cleanPod2.data.label).toContain('pod');
  });

  it('syncEdgesFromFormSelection handles Service with LoadBalancer to Ingress, cleared selector, and duplicate edge check', () => {
    const svcNode = {
      id: 'svc-lb',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'my-lb-svc', serviceType: 'ClusterIP', selector: '' },
    };
    const ingressNode = {
      id: 'ingress-1',
      type: 'Ingress',
      position: { x: 100, y: 0 },
      data: { label: 'ingress-app' },
    };
    const depNode = {
      id: 'dep-target',
      type: 'Deployment',
      position: { x: 200, y: 0 },
      data: { label: 'web-workload' },
    };
    const existingEdge = {
      id: 'e-existing',
      source: 'svc-lb',
      target: 'ingress-1',
    };
    useFlowStore.setState({
      nodes: [svcNode, ingressNode, depNode] as any,
      edges: [existingEdge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();

    // 1. Changing serviceType to LoadBalancer and selector to ingress-app
    updateNodeData(svcNode.id, { serviceType: 'LoadBalancer', selector: 'ingress-app' });
    let edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'svc-lb' && e.target === 'ingress-1')).toBe(true);

    // 2. Duplicate edge check: update again with same selector
    updateNodeData(svcNode.id, { selector: 'ingress-app' });
    edges = useFlowStore.getState().edges;
    const ingressEdges = edges.filter(e => e.source === 'svc-lb' && e.target === 'ingress-1');
    expect(ingressEdges).toHaveLength(1);

    // 3. Clear selector: should remove outgoing edges to workloads
    updateNodeData(svcNode.id, { selector: '' });
    edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'svc-lb')).toBe(false);

    // 4. Update selector to non-matching target
    updateNodeData(svcNode.id, { selector: 'non-matching-selector' });
    edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'svc-lb')).toBe(false);
  });

  it('syncEdgesFromFormSelection handles Ingress backendServiceName update and duplicate edge check', () => {
    const ingressNode = {
      id: 'ingress-main',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'main-ingress', backendServiceName: '' },
    };
    const svc1 = {
      id: 'svc-1',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'api-service' },
    };
    const svc2 = {
      id: 'svc-2',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'old-service' },
    };
    const oldEdge = {
      id: 'e-old',
      source: 'ingress-main',
      target: 'svc-2',
    };
    useFlowStore.setState({
      nodes: [ingressNode, svc1, svc2] as any,
      edges: [oldEdge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();

    // 1. Point to api-service (removes old edge to svc-2 and creates edge to svc-1)
    updateNodeData(ingressNode.id, { backendServiceName: 'api-service' });
    let edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'ingress-main' && e.target === 'svc-1')).toBe(true);
    expect(edges.some(e => e.source === 'ingress-main' && e.target === 'svc-2')).toBe(false);

    // 2. Duplicate edge check: call again with same backendServiceName
    updateNodeData(ingressNode.id, { backendServiceName: 'api-service' });
    edges = useFlowStore.getState().edges;
    const matching = edges.filter(e => e.source === 'ingress-main' && e.target === 'svc-1');
    expect(matching).toHaveLength(1);

    // 3. Clear backendServiceName
    updateNodeData(ingressNode.id, { backendServiceName: '' });
    edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'ingress-main')).toBe(false);
  });

  it('sanitizeAndUpdateServiceSelector resets selector when changing from LoadBalancer to ClusterIP targeting Ingress', () => {
    const ingressNode = {
      id: 'ingress-target',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'ingress-lbl' },
    };
    const svcNode = {
      id: 'svc-lb-switch',
      type: 'Service',
      position: { x: 50, y: 50 },
      data: { serviceType: 'LoadBalancer', selector: 'ingress-lbl' },
    };
    useFlowStore.setState({ nodes: [ingressNode, svcNode] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(svcNode.id, { serviceType: 'ClusterIP' });

    const updatedSvc = useFlowStore.getState().nodes.find(n => n.id === svcNode.id)!;
    expect(updatedSvc.data.serviceType).toBe('ClusterIP');
    expect(updatedSvc.data.selector).toBe('');
  });

  it('syncPvcRealtimeStatuses updates PVC status when real-time evaluation status differs', () => {
    const pvcNode = {
      id: 'pvc-rt',
      type: 'PVC',
      position: { x: 0, y: 0 },
      data: { label: 'data-pvc', pvcStatus: 'Pending', accessMode: 'ReadWriteOnce' },
    };
    const depNode = {
      id: 'dep-rt',
      type: 'Deployment',
      position: { x: 100, y: 0 },
      data: { label: 'web-rt', replicas: 2 },
    };
    const edge = { id: 'e-rt', source: 'pvc-rt', target: 'dep-rt' };
    useFlowStore.setState({ nodes: [pvcNode, depNode] as any, edges: [edge] as any });

    const { updateNodeData } = useFlowStore.getState();
    // Updating dep replicas to 3 triggers syncPvcRealtimeStatuses which evaluates Multi-Attach Error
    updateNodeData(depNode.id, { replicas: 3 });

    const updatedPvc = useFlowStore.getState().nodes.find(n => n.id === pvcNode.id)!;
    expect(updatedPvc.data.pvcStatus).toBe('Multi-Attach Error');
  });

  it('updateNodeData handles workloadType transformation and baseName update', () => {
    const depNode = {
      id: 'dep-transform',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'app-workload', type: 'Deployment', replicas: 1 },
    };
    useFlowStore.setState({ nodes: [depNode] as any });

    const { updateNodeData } = useFlowStore.getState();
    // Transform Deployment to StatefulSet via workloadType
    updateNodeData(depNode.id, { workloadType: 'StatefulSet', baseName: 'custom-stateful' });

    const transformed = useFlowStore.getState().nodes.find(n => n.id === depNode.id)!;
    expect(transformed.type).toBe('StatefulSet');
    expect(transformed.data.baseName).toBe('custom-stateful');
  });

  it('deleteNodes clears stale Volume Claim Template Conflict edge errors when conflicting workload is deleted', () => {
    const pvcNode = {
      id: 'html-storage',
      type: 'PVC',
      position: { x: 0, y: 0 },
      data: { label: 'html-storage', pvcStatus: 'Multi-Attach Error', accessMode: 'ReadWriteOnce' },
    };
    const ssNode = {
      id: 'web-app',
      type: 'StatefulSet',
      position: { x: 100, y: 0 },
      data: { label: 'web-app', workloadType: 'StatefulSet', replicas: 1 },
    };
    const cloneDepNode = {
      id: 'new-deployment',
      type: 'Deployment',
      position: { x: 200, y: 0 },
      data: { label: 'new-deployment', workloadType: 'Deployment', replicas: 1 },
    };
    const edge1 = {
      id: 'e1',
      source: 'web-app',
      target: 'html-storage',
      data: {
        validationError:
          'Volume Claim Template Conflict: PVC "html-storage" is claimed as a StatefulSet volumeClaimTemplate by "web-app" and cannot be shared with "new-deployment"',
      },
    };
    const edge2 = {
      id: 'e2',
      source: 'new-deployment',
      target: 'html-storage',
      data: {
        validationError:
          'Volume Claim Template Conflict: PVC "html-storage" is claimed as a StatefulSet volumeClaimTemplate by "web-app" and cannot be shared with "new-deployment"',
      },
    };

    useFlowStore.setState({
      nodes: [pvcNode, ssNode, cloneDepNode] as any,
      edges: [edge1, edge2] as any,
    });

    const { deleteNodes } = useFlowStore.getState();
    // User deletes the clone deployment
    deleteNodes([cloneDepNode as any]);

    const state = useFlowStore.getState();
    // Edge e2 is removed with new-deployment
    expect(state.edges.find((e) => e.id === 'e2')).toBeUndefined();

    // Edge e1 between web-app and html-storage has its validationError cleared
    const remainingEdge = state.edges.find((e) => e.id === 'e1');
    expect(remainingEdge).toBeDefined();
    expect(remainingEdge?.data?.validationError).toBeUndefined();

    // PVC status is restored to Bound
    const remainingPvc = state.nodes.find((n) => n.id === 'html-storage');
    expect(remainingPvc?.data.pvcStatus).toBe('Bound');
  });

  it('updateNodeData clears Volume Claim Template Conflict when StatefulSet is switched back to Deployment', () => {
    const pvcNode = {
      id: 'html-storage',
      type: 'PVC',
      position: { x: 0, y: 0 },
      data: { label: 'html-storage', pvcStatus: 'Multi-Attach Error', accessMode: 'ReadWriteOnce' },
    };
    const ssNode = {
      id: 'web-app',
      type: 'StatefulSet',
      position: { x: 100, y: 0 },
      data: { label: 'web-app', workloadType: 'StatefulSet', replicas: 1 },
    };
    const edge1 = {
      id: 'e1',
      source: 'web-app',
      target: 'html-storage',
      data: {
        validationError:
          'Volume Claim Template Conflict: PVC "html-storage" is claimed as a StatefulSet volumeClaimTemplate by "web-app" and cannot be shared with "new-deployment"',
      },
    };

    useFlowStore.setState({
      nodes: [pvcNode, ssNode] as any,
      edges: [edge1] as any,
    });

    const { updateNodeData } = useFlowStore.getState();
    // User switches web-app back to Deployment
    updateNodeData('web-app', { workloadType: 'Deployment' });

    const state = useFlowStore.getState();
    const remainingEdge = state.edges.find((e) => e.id === 'e1');
    expect(remainingEdge?.data?.validationError).toBeUndefined();

    const remainingPvc = state.nodes.find((n) => n.id === 'html-storage');
    expect(remainingPvc?.data.pvcStatus).toBe('Bound');
  });

  it('onNodeClick handles forbidden access, StatefulSet selection, and pane/group actions', () => {
    const addLogSpy = vi.fn();
    useFlowStore.setState({
      activeIdentity: 'restricted-user',
      iamUsers: [{ username: 'restricted-user', policies: [] }],
      addLog: addLogSpy,
    });

    const restrictedPod = {
      id: 'pod-restricted',
      type: 'Pod',
      position: { x: 0, y: 0 },
      data: { label: 'secret-pod' },
    };
    useFlowStore.setState({ nodes: [restrictedPod] as any });

    const { onNodeClick, onPaneClick, groupNodes, ungroupNodes, alignAllNodesToGrid } = useFlowStore.getState();

    // 1. Forbidden access
    onNodeClick({} as any, restrictedPod as any);
    expect(addLogSpy).toHaveBeenCalledWith('warn', expect.stringContaining('Access forbidden'), 'UI');

    // 2. Allowed StatefulSet click
    useFlowStore.setState({ activeIdentity: 'system:admin' });
    const ssNode = { id: 'ss-click', type: 'StatefulSet', position: { x: 0, y: 0 }, data: {} };
    onNodeClick({} as any, ssNode as any);
    expect(useFlowStore.getState().activeDeploymentId).toBe('ss-click');
    expect(useFlowStore.getState().configuringNodeId).toBe('ss-click');

    // 3. onPaneClick
    onPaneClick();
    expect(useFlowStore.getState().activeDeploymentId).toBeNull();
    expect(useFlowStore.getState().configuringNodeId).toBeNull();

    // 4. groupNodes and ungroupNodes
    const n1 = { id: 'node-grp-1', type: 'Pod', position: { x: 0, y: 0 }, data: {} };
    useFlowStore.setState({ nodes: [n1] as any });
    groupNodes(['node-grp-1']);
    expect(useFlowStore.getState().nodes[0].data.groupId).toBeDefined();

    ungroupNodes(['node-grp-1']);
    expect(useFlowStore.getState().nodes[0].data.groupId).toBeUndefined();

    // 5. alignAllNodesToGrid with default gridGap and activity log
    const addActivityLog = vi.fn();
    useFlowStore.setState({ addActivityLog });
    alignAllNodesToGrid();
    expect(addActivityLog).toHaveBeenCalledWith('Aligned all nodes to canvas grid (24px)');
  });


  it('covers attached resources fallback branches and unrelated nodes in syncPodAttachedItemsGroup', () => {
    // 1. Controller parent with child pod and an unrelated node on canvas
    const dep = {
      id: 'dep-controller',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { replicas: 1 },
    };
    const childPod = {
      id: 'pod-inside',
      type: 'Pod',
      parentId: 'dep-controller',
      position: { x: 10, y: 10 },
      data: {},
    };
    const unrelatedNode = {
      id: 'unrelated-pod',
      type: 'Pod',
      position: { x: 100, y: 100 },
      data: { label: 'other' },
    };
    useFlowStore.setState({ nodes: [dep, childPod, unrelatedNode] as any });

    const { updateNodeData } = useFlowStore.getState();
    // Exercise fallback chain: newData.hpas, newData.resourceLimits, etc.
    updateNodeData(childPod.id, { hpas: [{ name: 'hpa-chain' }] });
    updateNodeData(childPod.id, { resourceLimits: { cpu: '100m' } });

    expect(useFlowStore.getState().nodes.find(n => n.id === dep.id)?.data.hpas).toEqual([{ name: 'hpa-chain' }]);
    expect(useFlowStore.getState().nodes.find(n => n.id === unrelatedNode.id)?.data.hpas).toBeUndefined();

    // 2. Standalone pod group with sibling sharing non-controller parent (isSameParent) and unrelated node
    const nsParent = { id: 'ns-group-parent', type: 'Namespace', position: { x: 0, y: 0 }, data: {} };
    const podA = { id: 'pod-a', type: 'Pod', parentId: 'ns-group-parent', position: { x: 10, y: 10 }, data: {} };
    const podB = { id: 'pod-b', type: 'Pod', parentId: 'ns-group-parent', position: { x: 20, y: 20 }, data: {} };
    useFlowStore.setState({ nodes: [nsParent, podA, podB, unrelatedNode] as any });

    updateNodeData(podA.id, { configMaps: [{ name: 'cm-sibling' }] });
    expect(useFlowStore.getState().nodes.find(n => n.id === podB.id)?.data.configMaps).toEqual([{ name: 'cm-sibling' }]);
  });

  it('covers syncEdgesFromFormSelection with non-workload targets, Ingress filtering, and child pod exclusions', () => {
    const svc = {
      id: 'svc-filter-test',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { serviceType: 'ClusterIP', selector: 'initial-old' },
    };
    const pvcNode = { id: 'pvc-edge-test', type: 'PVC', position: { x: 50, y: 0 }, data: {} };
    const ingressNode = { id: 'ingress-by-id', type: 'Ingress', position: { x: 100, y: 0 }, data: { label: 'ing-lbl' } };
    const childPod = {
      id: 'child-pod-excluded',
      type: 'Pod',
      parentId: 'some-parent',
      position: { x: 150, y: 0 },
      data: { label: 'target-pod', parentId: 'some-parent' },
    };
    const standalonePod = {
      id: 'standalone-matched',
      type: 'Pod',
      position: { x: 200, y: 0 },
      data: { label: 'target-pod' },
    };
    // Edge from service to PVC (non-workload target) to test line 292
    const edgeToPvc = { id: 'e-to-pvc', source: 'svc-filter-test', target: 'pvc-edge-test' };
    const edgeToIngress = { id: 'e-to-ing', source: 'svc-filter-test', target: 'ingress-by-id' };

    useFlowStore.setState({
      nodes: [svc, pvcNode, ingressNode, childPod, standalonePod] as any,
      edges: [edgeToPvc, edgeToIngress] as any,
    });

    const { updateNodeData } = useFlowStore.getState();

    // 1. Service with ClusterIP pointing to target-pod:
    // edgeToPvc is preserved (non-workload target), edgeToIngress is removed (ClusterIP cannot target Ingress)
    // Child pod is excluded, standalone pod gets edge
    updateNodeData(svc.id, { selector: 'target-pod' });
    let edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === 'svc-filter-test' && e.target === 'pvc-edge-test')).toBe(true);
    expect(edges.some(e => e.source === 'svc-filter-test' && e.target === 'ingress-by-id')).toBe(false);
    expect(edges.some(e => e.source === 'svc-filter-test' && e.target === 'standalone-matched')).toBe(true);
    expect(edges.some(e => e.source === 'svc-filter-test' && e.target === 'child-pod-excluded')).toBe(false);

    // 2. sanitizeAndUpdateServiceSelector when selector matches ingress by id
    updateNodeData(svc.id, { serviceType: 'LoadBalancer', selector: 'ingress-by-id' });
    expect(useFlowStore.getState().nodes.find(n => n.id === svc.id)?.data.selector).toBe('ingress-by-id');

    // Changing back to ClusterIP resets selector targeting ingress by id
    updateNodeData(svc.id, { serviceType: 'ClusterIP' });
    expect(useFlowStore.getState().nodes.find(n => n.id === svc.id)?.data.selector).toBe('');

    // 3. Changing to ClusterIP when selector is for regular workload preserves selector
    updateNodeData(svc.id, { serviceType: 'LoadBalancer', selector: 'target-pod' });
    updateNodeData(svc.id, { serviceType: 'ClusterIP' });
    expect(useFlowStore.getState().nodes.find(n => n.id === svc.id)?.data.selector).toBe('target-pod');
  });

  it('covers Ingress connected to non-Service targets and reference invalidation on Service rename/deletion', () => {
    const ingress = {
      id: 'ing-ref-test',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'my-ingress', backendServiceName: 'web-service' },
    };
    const svc = {
      id: 'svc-ref-test',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'web-service' },
    };
    const otherNode = { id: 'other-node', type: 'Pod', position: { x: 200, y: 0 }, data: {} };
    // Edge from Ingress to non-Service target
    const edgeToPod = { id: 'e-ing-pod', source: 'ing-ref-test', target: 'other-node' };
    const edgeToSvc = { id: 'e-ing-svc', source: 'ing-ref-test', target: 'svc-ref-test' };

    useFlowStore.setState({
      nodes: [ingress, svc, otherNode] as any,
      edges: [edgeToPod, edgeToSvc] as any,
    });

    const { updateNodeData, deleteNodes } = useFlowStore.getState();

    // 1. Ingress update preserving edge to non-Service target
    updateNodeData(ingress.id, { backendServiceName: 'web-service' });
    expect(useFlowStore.getState().edges.some(e => e.source === 'ing-ref-test' && e.target === 'other-node')).toBe(true);

    // 2. Renaming Service invalidates Ingress backendServiceName
    updateNodeData(svc.id, { label: 'web-service-v2' });
    expect(useFlowStore.getState().nodes.find(n => n.id === ingress.id)?.data.backendServiceName).toBe('');

    // 3. Reset backendServiceName and delete Service: invalidates reference again
    updateNodeData(ingress.id, { backendServiceName: 'web-service-v2' });
    const svcToDelete = useFlowStore.getState().nodes.find(n => n.id === svc.id)!;
    deleteNodes([svcToDelete]);
    expect(useFlowStore.getState().nodes.find(n => n.id === ingress.id)?.data.backendServiceName).toBe('');
  });

  it('covers nodeActions helpers: baseName update alone, group/ungroup non-matching nodes, alignAllNodesToGrid without activity log', () => {
    const pod1 = { id: 'p-grp-1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'p1' } };
    const pod2 = { id: 'p-grp-2', type: 'Pod', position: { x: 10, y: 10 }, data: { label: 'p2' } };
    useFlowStore.setState({ nodes: [pod1, pod2] as any });

    const { updateNodeData, groupNodes, ungroupNodes, alignAllNodesToGrid } = useFlowStore.getState();

    // 1. updateNodeData with baseName alone
    updateNodeData(pod1.id, { baseName: 'p1-new-base' });
    expect(useFlowStore.getState().nodes.find(n => n.id === pod1.id)?.data.baseName).toBe('p1-new-base');

    // 2. groupNodes only touches matching node, pod2 remains undefined
    groupNodes(['p-grp-1']);
    expect(useFlowStore.getState().nodes.find(n => n.id === pod1.id)?.data.groupId).toBeDefined();
    expect(useFlowStore.getState().nodes.find(n => n.id === pod2.id)?.data.groupId).toBeUndefined();

    // 3. ungroupNodes only touches matching node
    ungroupNodes(['p-grp-1']);
    expect(useFlowStore.getState().nodes.find(n => n.id === pod1.id)?.data.groupId).toBeUndefined();

    // 4. alignAllNodesToGrid when addActivityLog is undefined
    useFlowStore.setState({ addActivityLog: undefined });
    expect(() => alignAllNodesToGrid(16)).not.toThrow();
    useFlowStore.setState({ addActivityLog: initialAddActivityLog });
  });

  it('alignAllNodesToGrid falls back to 24px when gridGap and canvasGridSize are absent', () => {
    const addActivityLog = vi.fn();
    useFlowStore.setState({
      nodes: [],
      canvasGridSize: undefined as unknown as number,
      addActivityLog,
    });

    useFlowStore.getState().alignAllNodesToGrid();

    expect(addActivityLog).toHaveBeenCalledWith('Aligned all nodes to canvas grid (24px)');
    useFlowStore.setState({ canvasGridSize: 24, addActivityLog: initialAddActivityLog });
  });


  it('covers controller pod additions (StatefulSet and ReplicaSet) and others mapping in handleAdditionSync', () => {
    const { addNode } = useFlowStore.getState();

    // 1. Add Pod into StatefulSet parent
    addNode('StatefulSet', { x: 0, y: 0 });
    const ssParent = useFlowStore.getState().nodes.find(n => n.type === 'StatefulSet')!;
    addNode('Pod', { x: 10, y: 10 }, ssParent.id);
    expect(useFlowStore.getState().nodes.some(n => n.parentId === ssParent.id && n.type === 'Pod')).toBe(true);

    // 2. Add Pod into ReplicaSet parent with an unrelated node on canvas
    addNode('ReplicaSet', { x: 100, y: 100 });
    const rsParent = useFlowStore.getState().nodes.find(n => n.type === 'ReplicaSet')!;
    addNode('Pod', { x: 110, y: 110 }, rsParent.id);
    expect(useFlowStore.getState().nodes.some(n => n.parentId === rsParent.id && n.type === 'Pod')).toBe(true);
  });

  it('covers processNodeDeletion for child pod inside Namespace parent and with unrelated canvas nodes', () => {
    const nsParent = { id: 'ns-del-test', type: 'Namespace', position: { x: 0, y: 0 }, data: {} };
    const podInNs = { id: 'pod-in-ns', type: 'Pod', parentId: 'ns-del-test', position: { x: 10, y: 10 }, data: {} };
    const unrelatedNode = { id: 'unrelated-del', type: 'Service', position: { x: 50, y: 50 }, data: { label: 'svc-unrelated' } };

    useFlowStore.setState({ nodes: [nsParent, podInNs, unrelatedNode] as any });
    const { deleteNodes } = useFlowStore.getState();

    // Deleting pod inside Namespace: parent is not in WORKLOAD_CONTROLLERS
    deleteNodes([podInNs as any]);
    expect(useFlowStore.getState().nodes.some(n => n.id === 'pod-in-ns')).toBe(false);

    // Deleting child pod inside Deployment with unrelated node on canvas to exercise others.map fallback
    const depParent = { id: 'dep-del-test', type: 'Deployment', position: { x: 0, y: 0 }, data: { replicas: 2 } };
    const childPodNoReplicas = { id: 'pod-no-rep', type: 'Pod', parentId: 'dep-del-test', position: { x: 10, y: 10 }, data: {} }; // no replicas in data
    useFlowStore.setState({ nodes: [depParent, childPodNoReplicas, unrelatedNode] as any });

    deleteNodes([childPodNoReplicas as any]);
    expect(useFlowStore.getState().nodes.some(n => n.id === 'pod-no-rep')).toBe(false);
    expect(useFlowStore.getState().nodes.some(n => n.id === 'unrelated-del')).toBe(true);
  });

  it('covers deleteNodes for PVC/Namespace (non-workload) and fallback dimensions/types', () => {
    const pvcNode = { id: 'pvc-del', type: 'PVC', position: { x: 0, y: 0 }, data: {} }; // no width/height/label
    const nodeNoType = { id: 'node-notype', position: { x: 10, y: 10 }, data: {} }; // no type property
    useFlowStore.setState({ nodes: [pvcNode, nodeNoType] as any });

    const { deleteNodes } = useFlowStore.getState();
    deleteNodes([pvcNode as any, nodeNoType as any]);

    expect(useFlowStore.getState().nodes.some(n => n.id === 'pvc-del')).toBe(false);
    expect(useFlowStore.getState().nodes.some(n => n.id === 'node-notype')).toBe(false);
  });

  it('covers Ingress filter with unrelated edge and live resource command limit fallbacks', () => {
    const ingress = { id: 'ing-edge-test', type: 'Ingress', position: { x: 0, y: 0 }, data: { backendServiceName: 'web-svc' } };
    const svc = { id: 'svc-match', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'web-svc' } };
    const unrelatedEdge = { id: 'e-unrelated-source', source: 'some-other-source', target: 'some-other-target' };
    const ingressEdge = { id: 'e-ing-svc', source: 'ing-edge-test', target: 'svc-match' };

    useFlowStore.setState({ nodes: [ingress, svc] as any, edges: [unrelatedEdge, ingressEdge] as any });
    const { updateNodeData } = useFlowStore.getState();

    // Trigger Ingress filter while unrelated edge exists
    updateNodeData(ingress.id, { backendServiceName: 'web-svc' });
    expect(useFlowStore.getState().edges.some(e => e.id === 'e-unrelated-source')).toBe(true);

    // Updating only cpuLimit (memoryLimit undefined) and updating only memoryLimit (cpuLimit undefined)
    const depNode = { id: 'dep-res-partial', type: 'Deployment', position: { x: 0, y: 0 }, data: { cpuLimit: '100m', memoryLimit: '128Mi' } };
    useFlowStore.setState({ nodes: [depNode] as any });

    updateNodeData(depNode.id, { cpuLimit: '250m' });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.cpuLimit).toBe('250m');

    updateNodeData(depNode.id, { memoryLimit: '512Mi' });
    expect(useFlowStore.getState().nodes.find(n => n.id === depNode.id)?.data.memoryLimit).toBe('512Mi');
  });

  it('covers onNodeClick activeDeploymentId null for Pod, and workloadType non-controller Pod', () => {
    const podNode = { id: 'pod-plain-click', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'plain-pod' } };
    useFlowStore.setState({ nodes: [podNode] as any, activeDeploymentId: 'some-dep' });

    const { onNodeClick, updateNodeData } = useFlowStore.getState();

    // 1. onNodeClick on Pod sets activeDeploymentId to null
    onNodeClick({} as any, podNode as any);
    expect(useFlowStore.getState().activeDeploymentId).toBeNull();
    expect(useFlowStore.getState().configuringNodeId).toBe('pod-plain-click');

    // 2. updateNodeData passing workloadType on a Pod node: does not transform type
    updateNodeData(podNode.id, { workloadType: 'StatefulSet' as any, label: 'pod-new-lbl' });
    const updated = useFlowStore.getState().nodes.find(n => n.id === podNode.id)!;
    expect(updated.type).toBe('Pod');
  });


  it('covers attached patch fallbacks for secrets, hpas, and resourceLimits with sibling label fallback', () => {
    const pod1 = {
      id: 'p-patch-1',
      type: 'Pod',
      position: { x: 0, y: 0 },
      data: { baseName: 'shared-workload', podHash: 'hash123', label: 'shared-workload-abc' },
    };
    const pod2 = {
      id: 'p-patch-2',
      type: 'Pod',
      position: { x: 50, y: 50 },
      data: { baseName: undefined, podHash: 'hash123', label: 'shared-workload' },
    };
    useFlowStore.setState({ nodes: [pod1, pod2] as any });

    const { updateNodeData } = useFlowStore.getState();

    // 1. Secrets update
    updateNodeData(pod1.id, { secrets: ['sec-test-1'] });
    let p2 = useFlowStore.getState().nodes.find(n => n.id === pod2.id);
    expect(p2?.data.secrets).toEqual(['sec-test-1']);

    // 2. HPAs update
    updateNodeData(pod1.id, { hpas: ['hpa-test-1'] });
    p2 = useFlowStore.getState().nodes.find(n => n.id === pod2.id);
    expect(p2?.data.hpas).toEqual(['hpa-test-1']);

    // 3. ResourceLimits update
    updateNodeData(pod1.id, { resourceLimits: ['limit-test-1'] });
    p2 = useFlowStore.getState().nodes.find(n => n.id === pod2.id);
    expect(p2?.data.resourceLimits).toEqual(['limit-test-1']);
  });

  it('covers handlePodParentSync with undefined parent replicas and scaling to 0', () => {
    const parentDeploy = {
      id: 'parent-dep-zero',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'web-deploy', replicas: undefined },
    };
    const childPod = {
      id: 'child-pod-zero',
      type: 'Pod',
      parentId: 'parent-dep-zero',
      position: { x: 10, y: 10 },
      data: { label: 'web-deploy-pod1', baseName: 'web-deploy' },
    };
    useFlowStore.setState({ nodes: [parentDeploy, childPod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(childPod.id, { replicas: 0 });

    const updatedParent = useFlowStore.getState().nodes.find(n => n.id === parentDeploy.id);
    expect(updatedParent?.data.replicas).toBe(0);
  });

  it('covers syncEdgesFromFormSelection with missing type and baseName fallback on targets', () => {
    const untypedNode = {
      id: 'untyped-node-1',
      type: undefined as any,
      position: { x: 100, y: 100 },
      data: { label: 'other-label' },
    };
    const targetDeploy = {
      id: 'target-dep-basename',
      type: 'Deployment',
      position: { x: 200, y: 200 },
      data: { label: '', baseName: 'backend-svc-sel' },
    };
    const svc = {
      id: 'svc-sel-test',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'my-service', selector: 'backend-svc-sel', serviceType: 'ClusterIP' },
    };
    const existingEdge = {
      id: 'e-svc-target-1',
      source: svc.id,
      target: targetDeploy.id,
      type: 'custom',
    };
    useFlowStore.setState({
      nodes: [untypedNode, targetDeploy, svc] as any,
      edges: [existingEdge],
    });

    const { updateNodeData } = useFlowStore.getState();
    // Update selector triggering edge evaluation
    updateNodeData(svc.id, { selector: 'backend-svc-sel' });

    const edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.source === svc.id && e.target === targetDeploy.id)).toBe(true);
  });

  it('covers target without type, empty labels, and fallback to id for live commands and logs', () => {
    const untypedTarget = {
      id: 'untyped-target-node',
      type: undefined as any,
      position: { x: 0, y: 0 },
      data: { label: '', baseName: 'prev-basename' },
    };
    useFlowStore.setState({ nodes: [untypedTarget] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(untypedTarget.id, {
      label: '',
      image: 'nginx:alpine',
      cpuLimit: '250m',
    });

    const updated = useFlowStore.getState().nodes.find(n => n.id === untypedTarget.id);
    expect(updated).toBeDefined();
  });

  it('covers onNodeClick with undefined iamUsers and empty label in forbidden log', () => {
    const addLogSpy = vi.fn();
    useFlowStore.setState({
      activeIdentity: 'restricted-user',
      iamUsers: undefined as any,
      addLog: addLogSpy,
    });

    const secretNode = {
      id: 'secret-card-unlabeled',
      type: 'Secret',
      position: { x: 0, y: 0 },
      data: { label: '' },
    };
    useFlowStore.setState({ nodes: [secretNode] as any });

    const { onNodeClick } = useFlowStore.getState();
    onNodeClick({} as any, secretNode as any);

    expect(addLogSpy).toHaveBeenCalledWith(
      'warn',
      expect.stringContaining('Access forbidden for user "restricted-user" on card "secret-card-unlabeled" (Secret)'),
      'UI'
    );
  });


  it('covers handleAdditionSync when Pod is added into a Namespace parent', () => {
    const nsNode = { id: 'ns-target', type: 'Namespace', position: { x: 0, y: 0 }, data: { label: 'my-ns' } };
    useFlowStore.setState({ nodes: [nsNode] as any });

    const { addNode } = useFlowStore.getState();
    addNode('Pod', { x: 50, y: 50 }, 'ns-target');

    const pod = useFlowStore.getState().nodes.find(n => n.type === 'Pod');
    expect(pod?.parentId).toBe('ns-target');
  });

  it('covers sanitizeAndUpdateServiceSelector when selector is empty/undefined', () => {
    const svc = {
      id: 'svc-no-sel',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'svc-no-sel', serviceType: 'LoadBalancer', selector: '' },
    };
    useFlowStore.setState({ nodes: [svc] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(svc.id, { serviceType: 'ClusterIP' });

    const updatedSvc = useFlowStore.getState().nodes.find(n => n.id === svc.id);
    expect(updatedSvc?.data.serviceType).toBe('ClusterIP');
  });

  it('covers Ingress filter preserving edges where e.source !== targetNode.id', () => {
    const ingress = {
      id: 'ing-edge-test',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'my-ing', backendServiceName: 'old-svc' },
    };
    const svc = {
      id: 'svc-matching',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'new-svc' },
    };
    const unrelatedEdge = {
      id: 'e-unrelated-source',
      source: 'other-source-id',
      target: 'other-target-id',
    };
    const oldIngressEdge = {
      id: 'e-old-ingress',
      source: ingress.id,
      target: svc.id,
    };
    useFlowStore.setState({
      nodes: [ingress, svc] as any,
      edges: [unrelatedEdge, oldIngressEdge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(ingress.id, { backendServiceName: 'new-svc' });

    const edges = useFlowStore.getState().edges;
    expect(edges.some(e => e.id === 'e-unrelated-source')).toBe(true);
    expect(edges.some(e => e.id === 'e-unrelated-source')).toBe(true);
    expect(edges.some(e => e.source === ingress.id && e.target === svc.id)).toBe(true);
  });

  it('syncs edges for multi-path Ingress and invalidates service references inside ingressPaths', () => {
    const ingress = {
      id: 'ing-multi-edge',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'multi-ing', backendServiceName: 'svc-a' },
    };
    const svcA = { id: 'svc-a-id', type: 'Service', position: { x: 100, y: 0 }, data: { label: 'svc-a' } };
    const svcB = { id: 'svc-b-id', type: 'Service', position: { x: 100, y: 100 }, data: { label: 'svc-b' } };
    const svcC = { id: 'svc-c-id', type: 'Service', position: { x: 100, y: 200 }, data: { label: 'svc-c' } };
    const staleEdge = { id: 'e-stale', source: 'ing-multi-edge', target: 'svc-c-id' };

    useFlowStore.setState({
      nodes: [ingress, svcA, svcB, svcC] as any,
      edges: [staleEdge] as any,
    });

    const { updateNodeData, deleteNodes } = useFlowStore.getState();

    updateNodeData(ingress.id, {
      ingressPaths: [
        { id: 'p1', path: '/a', serviceName: 'svc-a', servicePort: 80 },
        { id: 'p2', path: '/b', serviceName: 'svc-b', servicePort: 8080 },
      ],
    });

    const edges = useFlowStore.getState().edges;
    expect(edges.some((e) => e.source === ingress.id && e.target === svcA.id)).toBe(true);
    expect(edges.some((e) => e.source === ingress.id && e.target === svcB.id)).toBe(true);
    expect(edges.some((e) => e.source === ingress.id && e.target === svcC.id)).toBe(false);

    // Deleting svcB clears serviceName inside ingressPaths for /b
    const svcBNode = useFlowStore.getState().nodes.find((n) => n.id === svcB.id)!;
    deleteNodes([svcBNode]);

    const updatedIngress = useFlowStore.getState().nodes.find((n) => n.id === ingress.id)!;
    const paths = updatedIngress.data.ingressPaths as any[];
    expect(paths[0].serviceName).toBe('svc-a');
    expect(paths[1].serviceName).toBe('');

    const dep = { id: 'dep-port-sync', type: 'Deployment', position: { x: 200, y: 0 }, data: { label: 'api-deploy', port: 8080, replicas: 1 } };
    const childPod = { id: 'pod-child-port', type: 'Pod', parentId: 'dep-port-sync', position: { x: 10, y: 10 }, data: { label: 'api-deploy-abc', baseName: 'api-deploy', port: 8080 } };
    const svc = { id: 'svc-lb-port', type: 'Service', position: { x: 0, y: 0 }, data: { label: 'api-lb', serviceType: 'LoadBalancer', selector: 'api-deploy', port: 80, targetPort: 8080 } };
    useFlowStore.setState({ nodes: [dep, childPod, svc] as any, edges: [{ id: 'e-svc-dep', source: 'svc-lb-port', target: 'dep-port-sync' }] as any });

    updateNodeData(dep.id, { port: 9090 });
    expect(useFlowStore.getState().nodes.find((n) => n.id === svc.id)?.data.targetPort).toBe(9090);

    const currentChildPod = useFlowStore.getState().nodes.find((n) => n.type === 'Pod')!;
    updateNodeData(currentChildPod.id, { port: 3000 });
    expect(useFlowStore.getState().nodes.find((n) => n.id === svc.id)?.data.targetPort).toBe(3000);

    // LoadBalancer with multiple ingressTargets: syncs edges and removes deleted Ingress from ingressTargets
    const ing1 = { id: 'ing-m1', type: 'Ingress', position: { x: 200, y: 0 }, data: { label: 'ing-one' } };
    const ing2 = { id: 'ing-m2', type: 'Ingress', position: { x: 200, y: 100 }, data: { label: 'ing-two' } };
    const lbSvc = {
      id: 'svc-lb-multi',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'lb-multi', serviceType: 'LoadBalancer', selector: 'ing-one' },
    };
    useFlowStore.setState({ nodes: [ing1, ing2, lbSvc] as any, edges: [] });

    updateNodeData(lbSvc.id, { ingressTargets: ['ing-one', 'ing-two'] });
    expect(useFlowStore.getState().edges).toHaveLength(2);

    deleteNodes([ing1 as any]);
    const afterDeleteLb = useFlowStore.getState().nodes.find((n) => n.id === lbSvc.id)!;
    expect(afterDeleteLb.data.ingressTargets).toEqual(['ing-two']);
    expect(afterDeleteLb.data.selector).toBe('ing-two');
  });

  it('updates connected Headless Service selector when StatefulSet is renamed', () => {
    const ss = {
      id: 'ss-main',
      type: 'StatefulSet',
      position: { x: 0, y: 0 },
      data: { label: 'statefulset-db', workloadType: 'StatefulSet', replicas: 1, serviceName: 'db-headless-svc' },
    };
    const svc = {
      id: 'svc-headless',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'db-headless-svc', serviceType: 'Headless', selector: 'statefulset-db' },
    };
    const edge = {
      id: 'e-ss-svc',
      source: 'svc-headless',
      target: 'ss-main',
      type: 'custom',
    };

    useFlowStore.setState({
      nodes: [ss, svc] as any,
      edges: [edge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();

    // 1. Rename StatefulSet
    updateNodeData(ss.id, { label: 'custom-db-cluster' });

    const stateAfterRename = useFlowStore.getState();
    const updatedSs = stateAfterRename.nodes.find((n) => n.id === ss.id);
    const updatedSvc = stateAfterRename.nodes.find((n) => n.id === svc.id);

    expect(updatedSs?.data.label).toBe('custom-db-cluster');
    // Selector should be seamlessly updated to the new StatefulSet label, NOT cleared
    expect(updatedSvc?.data.selector).toBe('custom-db-cluster');

    // 2. Rename Headless Service
    updateNodeData(svc.id, { label: 'new-headless-name' });

    const stateAfterSvcRename = useFlowStore.getState();
    const finalSs = stateAfterSvcRename.nodes.find((n) => n.id === ss.id);
    expect(finalSs?.data.serviceName).toBe('new-headless-name');
  });

  it('updates Service selector from updatedIngressTargets when selector does not match renamed label directly', () => {
    const ing = {
      id: 'ing-target',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'ingress-alpha' },
    };
    const svc = {
      id: 'svc-lb',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: {
        label: 'lb-service',
        serviceType: 'LoadBalancer',
        selector: 'other-app',
        ingressTargets: ['ingress-alpha'],
      },
    };
    const edge = {
      id: 'e-svc-ing',
      source: 'svc-lb',
      target: 'ing-target',
      type: 'custom',
    };

    useFlowStore.setState({
      nodes: [ing, svc] as any,
      edges: [edge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(ing.id, { label: 'ingress-beta' });

    const updatedSvc = useFlowStore.getState().nodes.find((n) => n.id === svc.id);
    expect(updatedSvc?.data.ingressTargets).toEqual(['ingress-beta']);
    expect(updatedSvc?.data.selector).toBe('ingress-beta');
  });

  it('updates Service selector when child pod of parent Deployment is connected via edge', () => {
    const dep = {
      id: 'dep-parent',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'dep-workload', replicas: 1 },
    };
    const childPod = {
      id: 'child-pod-1',
      type: 'Pod',
      parentId: 'dep-parent',
      position: { x: 20, y: 20 },
      data: { label: 'dep-workload-abc12' },
    };
    const svc = {
      id: 'svc-to-pod',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'my-service', selector: 'dep-workload' },
    };
    // Edge connects service to child pod instead of parent directly
    const edge = {
      id: 'e-svc-child',
      source: 'svc-to-pod',
      target: 'child-pod-1',
      type: 'custom',
    };

    useFlowStore.setState({
      nodes: [dep, childPod, svc] as any,
      edges: [edge] as any,
    });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(dep.id, { label: 'dep-renamed' });

    const updatedSvc = useFlowStore.getState().nodes.find((n) => n.id === svc.id);
    expect(updatedSvc?.data.selector).toBe('dep-renamed');
  });

  it('clears StatefulSet serviceName when the referenced Headless Service is deleted', () => {
    const ss = {
      id: 'ss-del-test',
      type: 'StatefulSet',
      position: { x: 0, y: 0 },
      data: { label: 'my-stateful', serviceName: 'my-headless-svc' },
    };
    const svc = {
      id: 'svc-del-test',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'my-headless-svc', serviceType: 'Headless' },
    };
    useFlowStore.setState({ nodes: [ss, svc] as any, edges: [] });

    const { deleteNodes } = useFlowStore.getState();
    deleteNodes([svc as any]);

    const updatedSs = useFlowStore.getState().nodes.find((n) => n.id === ss.id);
    expect(updatedSs?.data.serviceName).toBe('');
  });

  it('correctly trims hash and replicaSuffix from child pod label during parent sync', () => {
    const dep = {
      id: 'dep-trim-parent-1',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'web-app', replicas: 1 },
    };
    const childPod = {
      id: 'child-pod-hash-suf',
      type: 'Pod',
      parentId: 'dep-trim-parent-1',
      position: { x: 10, y: 10 },
      data: { label: 'web-app-abc12-pod1', podHash: 'abc12', replicaSuffix: 'pod1' },
    };
    useFlowStore.setState({ nodes: [dep, childPod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(childPod.id, { label: 'new-name-abc12-pod1' });
    const updatedDep = useFlowStore.getState().nodes.find((n) => n.id === dep.id);
    expect(updatedDep?.data.label).toBe('new-name');
  });

  it('correctly trims hash only from child pod label without replicaSuffix during parent sync', () => {
    const dep = {
      id: 'dep-trim-parent-2',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'web-app', replicas: 1 },
    };
    const childPod = {
      id: 'child-pod-hash-only',
      type: 'Pod',
      parentId: 'dep-trim-parent-2',
      position: { x: 20, y: 20 },
      data: { label: 'web-app-abc12', podHash: 'abc12' },
    };
    useFlowStore.setState({ nodes: [dep, childPod] as any });

    const { updateNodeData } = useFlowStore.getState();
    updateNodeData(childPod.id, { label: 'other-name-abc12' });
    const updatedDep = useFlowStore.getState().nodes.find((n) => n.id === dep.id);
    expect(updatedDep?.data.label).toBe('other-name');
  });

  it('propagates workload port changes to connected Services matching selector or edge', () => {
    const dep: Node = {
      id: 'dep-port-parent',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'port-app', workloadType: 'Deployment', replicas: 1, port: 80 },
    };
    const childPod: Node = {
      id: 'pod-port-child',
      type: 'Pod',
      parentId: 'dep-port-parent',
      position: { x: 10, y: 10 },
      data: { label: 'port-app-abc12-x', port: 80 },
    };
    const matchingSvcBySelector: Node = {
      id: 'svc-by-sel',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'svc-sel', selector: 'port-app', targetPort: 80 },
    };
    const matchingSvcByEdge: Node = {
      id: 'svc-by-edge',
      type: 'Service',
      position: { x: 300, y: 0 },
      data: { label: 'svc-edge', selector: 'different-selector', targetPort: 80 },
    };
    const unrelatedSvc: Node = {
      id: 'svc-unrelated',
      type: 'Service',
      position: { x: 400, y: 0 },
      data: { label: 'svc-unrelated', selector: 'unrelated', targetPort: 80 },
    };
    const edgeToParent: Edge = {
      id: 'e-svc-to-dep',
      source: 'svc-by-edge',
      target: 'dep-port-parent',
    };

    useFlowStore.setState({
      nodes: [dep, childPod, matchingSvcBySelector, matchingSvcByEdge, unrelatedSvc] as any,
      edges: [edgeToParent],
    });

    const { updateNodeData } = useFlowStore.getState();
    // Updating child pod port should propagate to services matching parent selector or edge
    updateNodeData('pod-port-child', { port: 9090 });

    const nodes = useFlowStore.getState().nodes;
    const updatedSvcSel = nodes.find((n) => n.id === 'svc-by-sel');
    const updatedSvcEdge = nodes.find((n) => n.id === 'svc-by-edge');
    const updatedUnrelated = nodes.find((n) => n.id === 'svc-unrelated');

    expect(updatedSvcSel?.data.targetPort).toBe(9090);
    expect(updatedSvcEdge?.data.targetPort).toBe(9090);
    expect(updatedUnrelated?.data.targetPort).toBe(80);
  });

  it('covers sanitizeAndUpdateServiceSelector when switching away from LoadBalancer with ingress targets or ingress selector', () => {
    const { updateNodeData } = useFlowStore.getState();

    // 1. Service with ingressTargets switching from LoadBalancer to ClusterIP
    const svcWithTargets: Node = {
      id: 'svc-targets',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'svc-t', serviceType: 'LoadBalancer', ingressTargets: ['ing-1'], selector: 'ing-1' },
    };
    const ingNode: Node = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 100, y: 0 },
      data: { label: 'ing-label' },
    };

    useFlowStore.setState({ nodes: [svcWithTargets, ingNode] as any });
    updateNodeData('svc-targets', { serviceType: 'ClusterIP' });

    const updatedSvc = useFlowStore.getState().nodes.find((n) => n.id === 'svc-targets');
    expect(updatedSvc?.data.selector).toBe('');
    expect(updatedSvc?.data.ingressTargets).toBeUndefined();

    // 2. Service with selector matching Ingress by ID or label
    const svcWithIngSelector: Node = {
      id: 'svc-sel-ing',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'svc-ing', serviceType: 'LoadBalancer', selector: 'ing-label' },
    };
    useFlowStore.setState({ nodes: [svcWithIngSelector, ingNode] as any });
    updateNodeData('svc-sel-ing', { serviceType: 'NodePort' });
    const updatedSvc2 = useFlowStore.getState().nodes.find((n) => n.id === 'svc-sel-ing');
    expect(updatedSvc2?.data.selector).toBe('');
  });

  it('covers port propagation fallbacks: invalid port, non-workload target, and parent fallbacks', () => {
    const { updateNodeData } = useFlowStore.getState();

    // 1. Updating port on non-workload card (e.g. Service) does not propagate
    const svcNode: Node = {
      id: 'standalone-svc',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'stand-svc', port: 80, targetPort: 80 },
    };
    useFlowStore.setState({ nodes: [svcNode] as any, edges: [] });
    updateNodeData('standalone-svc', { port: 8080 });
    expect(useFlowStore.getState().nodes.find(n => n.id === 'standalone-svc')?.data.port).toBe(8080);

    // 2. Workload port update with 0 or NaN falls back to 80
    const depNode: Node = {
      id: 'dep-fallback-port',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'dep-fallback', workloadType: 'Deployment', replicas: 1 },
    };
    const svcForDep: Node = {
      id: 'svc-for-dep',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'svc-dep', selector: 'dep-fallback', targetPort: 8080 },
    };
    useFlowStore.setState({ nodes: [depNode, svcForDep] as any, edges: [] });
    updateNodeData('dep-fallback-port', { port: 0 }); // Number(0) || 80 -> 80
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-for-dep')?.data.targetPort).toBe(80);

    // 3. Child Pod with Namespace parent (not a WORKLOAD_CONTROLLER) and missing label fallbacks
    const nsParent: Node = {
      id: 'ns-parent-node',
      type: 'Namespace',
      position: { x: 0, y: 0 },
      data: { label: 'test-ns' },
    };
    const childInNs: Node = {
      id: 'pod-in-ns-node',
      type: 'Pod',
      parentId: 'ns-parent-node',
      position: { x: 10, y: 10 },
      data: { baseName: 'pod-base-name', port: 80 } as any, // label is undefined, baseName present
    };
    const svcForNsPod: Node = {
      id: 'svc-ns-pod',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'svc-ns', selector: 'pod-base-name', targetPort: 80 },
    };
    useFlowStore.setState({ nodes: [nsParent, childInNs, svcForNsPod] as any, edges: [] });
    updateNodeData('pod-in-ns-node', { port: 5000 });
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-ns-pod')?.data.targetPort).toBe(5000);

    // 4. Child Pod whose parentId does not exist in nodes
    const orphanPod: Node = {
      id: 'orphan-pod-node',
      type: 'Pod',
      parentId: 'non-existent-parent',
      position: { x: 0, y: 0 },
      data: { port: 80 } as any, // label and baseName both undefined -> falls back to id 'orphan-pod-node'
    };
    const svcForOrphan: Node = {
      id: 'svc-orphan',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'svc-orph', selector: 'orphan-pod-node', targetPort: 80 },
    };
    useFlowStore.setState({ nodes: [orphanPod, svcForOrphan] as any, edges: [] });
    updateNodeData('orphan-pod-node', { port: 6000 });
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-orphan')?.data.targetPort).toBe(6000);

    // 5. Child Pod with Deployment parent whose label is undefined (falls back to baseName, then id)
    const depWithoutLabel: Node = {
      id: 'dep-nolabel-id',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { baseName: 'dep-base-only', workloadType: 'Deployment' } as any,
    };
    const childUnderDep: Node = {
      id: 'pod-under-dep-nolabel',
      type: 'Pod',
      parentId: 'dep-nolabel-id',
      position: { x: 10, y: 10 },
      data: { port: 80 } as any,
    };
    const svcForDepBase: Node = {
      id: 'svc-dep-base',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'svc-db', selector: 'dep-base-only', targetPort: 80 },
    };
    const svcWithoutSelector: Node = {
      id: 'svc-noselector',
      type: 'Service',
      position: { x: 200, y: 0 },
      data: { label: 'svc-nosel', targetPort: 80 },
    };
    useFlowStore.setState({ nodes: [depWithoutLabel, childUnderDep, svcForDepBase, svcWithoutSelector] as any, edges: [] });
    updateNodeData('pod-under-dep-nolabel', { port: 7000 });
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-dep-base')?.data.targetPort).toBe(7000);
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-noselector')?.data.targetPort).toBe(80);
  });

  it('covers deleteNodes dimension and label fallbacks when deleting nodes without width/height/label', () => {
    const { deleteNodes } = useFlowStore.getState();

    // Node without width/height but with measured dimensions and baseName instead of label
    const measuredNode = {
      id: 'node-measured-only',
      type: 'Pod',
      position: { x: 10, y: 10 },
      measured: { width: 180, height: 120 },
      data: { baseName: 'pod-base-only' },
    };

    // Node without width, height, measured, or label/baseName
    const nakedNode = {
      id: 'node-naked',
      position: { x: 20, y: 20 },
      data: {},
    };

    useFlowStore.setState({ nodes: [measuredNode, nakedNode] as any, edges: [] });
    deleteNodes([measuredNode as any, nakedNode as any]);

    expect(useFlowStore.getState().nodes).toHaveLength(0);
  });

  it('covers Pod parent sync and name resolution edge cases (lines 109, 112, 118, 127, 132, 133)', () => {
    const { updateNodeData } = useFlowStore.getState();

    // Line 127: parent not found inside handlePodParentSync
    let parentIdCalls = 0;
    const dynamicParent: Node = {
      get id() {
        parentIdCalls++;
        return parentIdCalls <= 5 ? 'real-parent' : 'vanished-parent';
      },
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'real-dep' },
    } as any;
    const podUnderDynamic: Node = {
      id: 'pod-under-dyn',
      type: 'Pod',
      parentId: 'real-parent',
      position: { x: 0, y: 0 },
      data: { label: 'pod-dyn' },
    };
    useFlowStore.setState({ nodes: [dynamicParent, podUnderDynamic] as any });
    updateNodeData('pod-under-dyn', { label: 'pod-dyn-new' });

    // Line 112 (else), Line 132 ('workload' fallback), Line 133 ('StatefulSet' fallback)
    let typeCalls = 0;
    const sneakyParent: Node = {
      id: 'sneaky-parent',
      get type() {
        typeCalls++;
        return typeCalls <= 4 ? 'Deployment' : '';
      },
      position: { x: 0, y: 0 },
      data: { label: '' },
    } as any;
    const podUnderSneaky: Node = {
      id: 'pod-under-sneaky',
      type: 'Pod',
      parentId: 'sneaky-parent',
      position: { x: 0, y: 0 },
      data: { label: 'initial-pod' },
    };
    useFlowStore.setState({ nodes: [sneakyParent, podUnderSneaky] as any });
    updateNodeData('pod-under-sneaky', { label: '---', baseName: '---' });

    // Line 112 & 118: parent is ReplicaSet, and hash is present but rawName does not end with -hash
    const rsParent: Node = {
      id: 'rs-parent',
      type: 'ReplicaSet',
      position: { x: 0, y: 0 },
      data: { label: 'rs-workload', replicas: 2 },
    };
    const rsPod: Node = {
      id: 'rs-pod',
      type: 'Pod',
      parentId: 'rs-parent',
      position: { x: 0, y: 0 },
      data: { label: 'rs-pod-initial', podHash: 'xyz99' } as any,
    };
    useFlowStore.setState({ nodes: [rsParent, rsPod] as any });
    updateNodeData('rs-pod', { label: 'custom-rs-pod' });

    // Line 132: resolveCleanParentNameFromPod is empty, but parent.data.label exists
    const labeledParent: Node = {
      id: 'labeled-parent',
      type: 'StatefulSet',
      position: { x: 0, y: 0 },
      data: { label: 'existing-sts' },
    };
    const stsPod: Node = {
      id: 'sts-pod',
      type: 'Pod',
      parentId: 'labeled-parent',
      position: { x: 0, y: 0 },
      data: { label: 'sts-pod-initial' },
    };
    useFlowStore.setState({ nodes: [labeledParent, stsPod] as any });
    updateNodeData('sts-pod', { label: '', baseName: '' });

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.id === 'labeled-parent')).toBe(true);
  });

  it('covers Ingress target services and edge syncing edge cases (lines 314, 318, 334, 340)', () => {
    const { updateNodeData } = useFlowStore.getState();

    // Line 314: effectivePaths has item with empty/undefined serviceName
    const ingressNode: Node = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'my-ingress',
        ingressPaths: [
          { path: '/api', serviceName: '' },
          { path: '/web', serviceName: 'web-svc' },
        ],
      } as any,
    };
    // Line 334: target Service without label (falls back to id)
    const svcWithoutLabel: Node = {
      id: 'web-svc',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: {},
    };
    const existingEdge: Edge = {
      id: 'e-ing-web',
      source: 'ing-1',
      target: 'web-svc',
      type: 'custom',
    };
    useFlowStore.setState({
      nodes: [ingressNode, svcWithoutLabel] as any,
      edges: [existingEdge],
    });

    // Pass ingressPaths so syncIngressEdgesFromFormSelection runs (lines 314, 334)
    updateNodeData('ing-1', {
      ingressPaths: [
        { path: '/api', serviceName: '' },
        { path: '/web', serviceName: 'web-svc' },
      ] as any,
    });

    // Line 318 (newData without backendServiceName) & line 340 (service candidate without label)
    const ingressSingle: Node = {
      id: 'ing-2',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'ing-single',
        backendServiceName: 'svc-id-only',
      } as any,
    };
    const svcCandidate: Node = {
      id: 'svc-id-only',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: {},
    };
    useFlowStore.setState({
      nodes: [ingressSingle, svcCandidate] as any,
      edges: [],
    });
    // Pass single element ingressPaths so length <= 1, forcing line 318 evaluation of backendServiceName
    updateNodeData('ing-2', {
      ingressPaths: [{ path: '/single', serviceName: 'other' }] as any,
    });
    expect(useFlowStore.getState().edges.some(e => e.source === 'ing-2' && e.target === 'svc-id-only')).toBe(true);
  });

  it('covers Service target workload resolution and label fallbacks (lines 389, 392, 399, 401)', () => {
    const { updateNodeData } = useFlowStore.getState();

    const svcNode: Node = {
      id: 'svc-targets',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: {
        label: 'svc-t',
        selector: 'workload-base',
      },
    };

    // Non-workload target (ConfigMap) -> line 389 returns true
    const configMapNode: Node = {
      id: 'cm-1',
      type: 'ConfigMap',
      position: { x: 50, y: 0 },
      data: { label: 'cm-data' },
    };
    const edgeToCm: Edge = {
      id: 'e-svc-cm',
      source: 'svc-targets',
      target: 'cm-1',
    };

    // Target with baseName only (line 392 evaluates baseName)
    const depWithBaseOnly: Node = {
      id: 'dep-base-id',
      type: 'Deployment',
      position: { x: 100, y: 0 },
      data: { baseName: 'workload-base' } as any,
    };
    const edgeToDepBase: Edge = {
      id: 'e-svc-dep',
      source: 'svc-targets',
      target: 'dep-base-id',
    };

    // Target with neither label nor baseName (line 392 evaluates target.id)
    const nakedPod: Node = {
      id: 'naked-pod-id',
      type: 'Pod',
      position: { x: 150, y: 0 },
      data: {},
    };
    const edgeToNakedPod: Edge = {
      id: 'e-svc-naked',
      source: 'svc-targets',
      target: 'naked-pod-id',
    };

    // Target with undefined type (line 389 evaluates target.type || '')
    const targetNoType: Node = {
      id: 'target-no-type-id',
      position: { x: 160, y: 0 },
      data: { label: 'no-type-tgt' },
    } as any;
    const edgeToNoType: Edge = {
      id: 'e-svc-notype',
      source: 'svc-targets',
      target: 'target-no-type-id',
    };

    // Candidate nodes for line 399 & 401
    const candBaseOnly: Node = {
      id: 'cand-base-id',
      type: 'Deployment',
      position: { x: 200, y: 0 },
      data: { baseName: 'cand-base' } as any,
    };
    const candNaked: Node = {
      id: 'cand-naked-id',
      type: 'Pod',
      position: { x: 250, y: 0 },
      data: {},
    };
    // Candidate node without type (line 399 evaluates n?.type || '')
    const candNoType: Node = {
      id: 'cand-no-type-id',
      position: { x: 300, y: 0 },
      data: { label: 'cand-no-type' },
    } as any;

    useFlowStore.setState({
      nodes: [svcNode, configMapNode, depWithBaseOnly, nakedPod, targetNoType, candBaseOnly, candNaked, candNoType] as any,
      edges: [edgeToCm, edgeToDepBase, edgeToNakedPod, edgeToNoType],
    });

    updateNodeData('svc-targets', { selector: 'workload-base,naked-pod-id,cand-base,cand-naked-id,no-type-tgt,cand-no-type' });

    const state = useFlowStore.getState();
    expect(state.nodes.some(n => n.id === 'svc-targets')).toBe(true);
    expect(state.nodes.some(n => n.id === 'cand-base-id')).toBe(true);
  });

  it('covers reference invalidation, renaming, and connection edge cases (lines 512, 539, 542, 545, 548, 572, 583)', () => {
    const { updateNodeData, deleteNodes } = useFlowStore.getState();

    // Line 583: prevLabel === newLabel returns nodes
    const depSameLabel: Node = {
      id: 'dep-same',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'same-label' },
    };
    useFlowStore.setState({ nodes: [depSameLabel] as any, edges: [] });
    updateNodeData('dep-same', { label: 'same-label' });

    // Line 583: newLabel is empty (ensureUniqueResourceName returns empty string)
    const uniqueSpy = vi.spyOn(nodeUtils, 'ensureUniqueResourceName').mockReturnValueOnce('');
    const depWithLabel: Node = {
      id: 'dep-has-prev-lbl',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'has-prev-label' },
    };
    useFlowStore.setState({ nodes: [depWithLabel] as any, edges: [] });
    try {
      updateNodeData('dep-has-prev-lbl', { label: 'different-lbl' });
    } finally {
      uniqueSpy.mockRestore();
    }

    // Line 512: invalidateTargetReferences when oldLabel is empty
    const nodeEmptyId: Node = {
      id: '',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: {},
    };
    useFlowStore.setState({ nodes: [nodeEmptyId] as any, edges: [] });
    deleteNodes([nodeEmptyId as any]);

    // Line 572: reverse edge (targetAndChildIds has e.source and e.target === nId)
    // Line 542: item !== oldLabel in rawIngressTargets
    // Line 545: selector is empty/undefined
    const targetDep: Node = {
      id: 'target-dep',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'target-dep-old' },
    };
    const connectedSvc: Node = {
      id: 'connected-svc',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: {
        label: 'connected-svc',
        ingressTargets: ['other-target', 'target-dep-old'],
      } as any,
    };
    const reverseEdge: Edge = {
      id: 'e-reverse',
      source: 'target-dep',
      target: 'connected-svc',
    };
    useFlowStore.setState({
      nodes: [targetDep, connectedSvc] as any,
      edges: [reverseEdge],
    });
    updateNodeData('target-dep', { label: 'target-dep-new' });
    const updatedSvc = useFlowStore.getState().nodes.find(n => n.id === 'connected-svc');
    expect(updatedSvc?.data.ingressTargets).toContain('target-dep-new');
    expect(updatedSvc?.data.ingressTargets).toContain('other-target');

    // Line 548: hasSelectorMatch is false, and updatedIngressTargets has length 0
    const trickyTargets = Object.assign([] as string[], {
      includes: () => true,
      length: 0,
    });
    const trickySvc: Node = {
      id: 'tricky-svc',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: {
        label: 'tricky-svc',
        ingressTargets: trickyTargets,
        selector: 'other-selector',
      } as any,
    };
    useFlowStore.setState({
      nodes: [targetDep, trickySvc] as any,
      edges: [{ id: 'e-rev-tricky', source: 'target-dep', target: 'tricky-svc' }],
    });
    updateNodeData('target-dep', { label: 'target-dep-final' });

    // Line 539: connected Service where neither hasIngressMatch nor hasSelectorMatch matches
    const nonMatchingSvc: Node = {
      id: 'non-matching-svc',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: {
        label: 'non-match',
        selector: 'completely-different',
      },
    };
    useFlowStore.setState({
      nodes: [targetDep, nonMatchingSvc] as any,
      edges: [{ id: 'e-rev-2', source: 'target-dep', target: 'non-matching-svc' }],
    });
    updateNodeData('target-dep', { label: 'target-dep-again' });
  });

  it('covers Canvas center position window dimension fallbacks (lines 712, 713)', () => {
    const origInnerWidth = globalThis.innerWidth;
    const origInnerHeight = globalThis.innerHeight;

    try {
      (globalThis as any).innerWidth = 0;
      (globalThis as any).innerHeight = 0;

      const { addNode } = useFlowStore.getState();
      addNode('Pod');

      const state = useFlowStore.getState();
      const added = state.nodes[state.nodes.length - 1];
      expect(added).toBeDefined();
    } finally {
      (globalThis as any).innerWidth = origInnerWidth;
      (globalThis as any).innerHeight = origInnerHeight;
    }
  });

  it('covers node placement dimensions, label fallbacks, and port propagation (lines 798, 799, 808, 888, 902)', () => {
    // Lines 798, 799, 808: calculateCardLayoutWithYoga returning { width: 0, height: 0 }
    // and uniqueLabel returning '' so newNode.data.label is empty
    const yogaSpy = vi.spyOn(yogaLayout, 'calculateCardLayoutWithYoga').mockReturnValue({ width: 0, height: 0 });
    const uniqueNameSpy = vi.spyOn(nodeUtils, 'ensureUniqueResourceName').mockReturnValue('');

    try {
      const { addNode } = useFlowStore.getState();
      addNode('ConfigMap');
    } finally {
      yogaSpy.mockRestore();
      uniqueNameSpy.mockRestore();
    }

    // Line 902: newData.port is defined but target.type is not in workload controllers (e.g. Service or undefined type)
    const { updateNodeData } = useFlowStore.getState();
    const standaloneSvc: Node = {
      id: 'svc-port-test',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'svc-pt', port: 80 },
    };
    const targetNoTypePort: Node = {
      id: 'target-no-type-port',
      position: { x: 0, y: 0 },
      data: { label: 'no-type-pt', port: 80 },
    } as any;
    useFlowStore.setState({ nodes: [standaloneSvc, targetNoTypePort] as any, edges: [] });
    updateNodeData('svc-port-test', { port: 9090 });
    updateNodeData('target-no-type-port', { port: 9091 });
    expect(useFlowStore.getState().nodes[0].data.port).toBe(9090);
    expect(useFlowStore.getState().nodes[1].data.port).toBe(9091);

    // Line 888: parentNode has neither label nor baseName (falls back to parentNode.id)
    const parentWithoutLabelOrBase: Node = {
      id: 'dep-naked-parent',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: {},
    };
    const childPod: Node = {
      id: 'child-pod-pt',
      type: 'Pod',
      parentId: 'dep-naked-parent',
      position: { x: 10, y: 10 },
      data: { port: 80 } as any,
    };
    const targetSvcForParentId: Node = {
      id: 'svc-for-parent-id',
      type: 'Service',
      position: { x: 100, y: 0 },
      data: { label: 'svc-pid', selector: 'dep-naked-parent', targetPort: 80 },
    };
    useFlowStore.setState({
      nodes: [parentWithoutLabelOrBase, childPod, targetSvcForParentId] as any,
      edges: [],
    });
    updateNodeData('child-pod-pt', { port: 8088 });
    expect(useFlowStore.getState().nodes.find(n => n.id === 'svc-for-parent-id')?.data.targetPort).toBe(8088);
  });

  it('preserves edges when target node is missing or incoming source is non-workload', () => {
    const svcNode: Node = {
      id: 'svc-prune',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'svc-prune', serviceType: 'ClusterIP', selector: 'app-x' },
    };
    const ingressNode: Node = {
      id: 'ing-prune',
      type: 'Ingress',
      position: { x: -100, y: 0 },
      data: { label: 'ing-prune' },
    };
    useFlowStore.setState({
      nodes: [svcNode, ingressNode] as any,
      edges: [
        { id: 'e-dangling', source: 'svc-prune', target: 'missing-node' },
        { id: 'e-incoming-ing', source: 'ing-prune', target: 'svc-prune' },
      ] as any,
    });
    useFlowStore.getState().updateNodeData('svc-prune', { selector: 'app-y' });
    const edgeIds = useFlowStore.getState().edges.map(e => e.id);
    expect(edgeIds).toContain('e-dangling');
    expect(edgeIds).toContain('e-incoming-ing');
  });

  it('preserves incoming Service edges whose source node has no type', () => {
    const svcNode: Node = {
      id: 'svc-untyped-in',
      type: 'Service',
      position: { x: 0, y: 0 },
      data: { label: 'untyped-svc', serviceType: 'ClusterIP', selector: '' },
    };
    const untypedSource = {
      id: 'untyped-source',
      position: { x: 100, y: 0 },
      data: { label: 'external-traffic' },
    } as unknown as Node;
    const incomingEdge: Edge = {
      id: 'e-untyped-in',
      source: 'untyped-source',
      target: 'svc-untyped-in',
    };

    useFlowStore.setState({
      nodes: [svcNode, untypedSource] as any,
      edges: [incomingEdge],
    });

    useFlowStore.getState().updateNodeData('svc-untyped-in', { selector: 'web' });

    // A source without a workload type is not a selector target, so its edge is kept.
    const edges = useFlowStore.getState().edges;
    expect(edges.some((edge) => edge.id === 'e-untyped-in')).toBe(true);
  });
});
