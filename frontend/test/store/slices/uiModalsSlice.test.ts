import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useFlowStore } from '@/store';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';

describe('uiModalsSlice actions', () => {
  beforeEach(() => {
    setBackendGateway(new MockBackendGateway());
    useFlowStore.setState({
      nodes: [],
      minimapPosition: 'bottom-right',
      roleModalTargetNode: null,
      configMapModalTargetNode: null,
      secretModalTargetNode: null,
      hpaModalTargetNode: null,
      vpaModalTargetNode: null,
      resourceLimitModalTargetNode: null,
      activeOverviewModal: null,
      savedConfigMaps: [],
      savedSecrets: [],
      savedHpas: [],
      savedVpas: [],
      savedResourceLimits: [],
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      internetProfileTargetId: null,
      isTerminalCommandTreeModalOpen: false,
      isResourceManagerOpen: false,
      resourceManagerTargetImage: null,
      alignmentGuideLines: null,
    } as any);
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('updates modal targets and standalone modal state', () => {
    let state = useFlowStore.getState();
    state.setMinimapPosition('top-left');
    expect(useFlowStore.getState().minimapPosition).toBe('top-left');

    state.setRoleModalTargetNode({ id: 'role', label: 'Role' });
    state.setConfigMapModalTargetNode({ id: 'cm', label: 'ConfigMap' });
    state.setSecretModalTargetNode({ id: 'sec', label: 'Secret' });
    state.setHpaModalTargetNode({ id: 'hpa', label: 'HPA' });
    state.setVpaModalTargetNode({ id: 'vpa', label: 'VPA' });
    state.setResourceLimitModalTargetNode({ id: 'rl', label: 'Limit' });
    state.setActiveOverviewModal('Deployment' as any);

    state = useFlowStore.getState();
    expect(state.roleModalTargetNode?.id).toBe('role');
    expect(state.configMapModalTargetNode?.id).toBe('cm');
    expect(state.secretModalTargetNode?.id).toBe('sec');
    expect(state.hpaModalTargetNode?.id).toBe('hpa');
    expect(state.vpaModalTargetNode?.id).toBe('vpa');
    expect(state.resourceLimitModalTargetNode?.id).toBe('rl');
    expect(state.activeOverviewModal).toBe('Deployment');

    state.setInternetProfileModalOpen(true);
    state.setInternetProfileModalDetached(true);
    state.setInternetProfileTargetId('node-internet-1');
    state.setTerminalCommandTreeModalOpen(true);
    state.setResourceManagerOpen(true, 'nginx:latest');
    state.setAlignmentGuideLines({ horizontal: 10, vertical: 20, snapX: 1, snapY: 2 });

    state = useFlowStore.getState();
    expect(state.isInternetProfileModalOpen).toBe(true);
    expect(state.isInternetProfileModalDetached).toBe(true);
    expect(state.internetProfileTargetId).toBe('node-internet-1');
    expect(state.isTerminalCommandTreeModalOpen).toBe(true);
    expect(state.isResourceManagerOpen).toBe(true);
    expect(state.resourceManagerTargetImage).toBe('nginx:latest');
    expect(state.alignmentGuideLines).toEqual({
      horizontal: 10,
      vertical: 20,
      snapX: 1,
      snapY: 2,
    });

    state.setResourceManagerOpen(false);
    expect(useFlowStore.getState().isResourceManagerOpen).toBe(false);
    expect(useFlowStore.getState().resourceManagerTargetImage).toBeNull();
  });

  it('adds, updates, and deletes saved config maps and secrets', () => {
    let state = useFlowStore.getState();
    state.setSavedConfigMaps([{ id: 'cm1', name: 'CM One' } as any]);
    state.addOrUpdateSavedConfigMap({ id: 'cm2', name: 'CM Two' } as any);
    state.addOrUpdateSavedConfigMap({ id: 'cm1', name: 'CM One Updated' } as any);
    state.deleteSavedConfigMap('cm2');
    expect(useFlowStore.getState().savedConfigMaps).toEqual([
      { id: 'cm1', name: 'CM One Updated' },
    ]);

    state = useFlowStore.getState();
    state.setSavedSecrets([{ id: 'sec1', name: 'Secret One' } as any]);
    state.addOrUpdateSavedSecret({ id: 'sec2', name: 'Secret Two' } as any);
    state.addOrUpdateSavedSecret({ id: 'sec1', name: 'Secret One Updated' } as any);
    state.deleteSavedSecret('sec2');
    expect(useFlowStore.getState().savedSecrets).toEqual([
      { id: 'sec1', name: 'Secret One Updated' },
    ]);
  });

  it('syncs added, updated, and deleted HPAs into saved items and nodes', () => {
    const hpa1 = { id: 'h1', name: 'HPA One', maxReplicas: 3 } as any;
    const hpa2 = { id: 'h2', name: 'HPA Two', maxReplicas: 4 } as any;
    useFlowStore.getState().setSavedVpas([]);
    useFlowStore.getState().setSavedHpas([hpa1]);
    useFlowStore.setState({
      savedHpas: [hpa1],
      savedVpas: [],
      nodes: [
        { id: 'n1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'd1', hpas: [hpa1, hpa2] } },
        { id: 'n2', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'd2' } },
      ] as any,
    });

    useFlowStore.getState().addOrUpdateSavedHpa({ ...hpa1, maxReplicas: 10 });
    let state = useFlowStore.getState();
    expect(state.savedHpas).toHaveLength(1);
    expect(state.savedHpas[0]).toMatchObject({ id: 'h1', maxReplicas: 10 });
    expect(state.savedHpas[0].updatedAt).toEqual(expect.any(Number));
    const updatedNodeHpas = state.nodes[0].data.hpas as any[];
    expect(updatedNodeHpas[0]).toMatchObject({ id: 'h1', maxReplicas: 10 });
    expect(updatedNodeHpas[1]).toBe(hpa2);
    expect(state.nodes[1].data.hpas).toBeUndefined();

    useFlowStore.getState().addOrUpdateSavedHpa({ ...hpa2, maxReplicas: 7 });
    state = useFlowStore.getState();
    expect(state.savedHpas).toHaveLength(2);
    expect(state.savedHpas.find((hpa) => hpa.id === 'h2')).toMatchObject({ maxReplicas: 7 });

    useFlowStore.getState().deleteSavedHpa('h1');
    state = useFlowStore.getState();
    expect(state.savedHpas.map((hpa) => hpa.id)).toEqual(['h2']);
    expect((state.nodes[0].data.hpas as any[]).map((hpa) => hpa.id)).toEqual(['h2']);
    expect(state.nodes[1].data.hpas).toBeUndefined();
  });

  it('syncs added, updated, and deleted VPAs into saved items and nodes', () => {
    const vpa1 = { id: 'v1', name: 'VPA One', maxReplicas: 3 } as any;
    const vpa2 = { id: 'v2', name: 'VPA Two', maxReplicas: 4 } as any;
    useFlowStore.getState().setSavedVpas([vpa1]);
    useFlowStore.setState({
      savedVpas: [vpa1],
      nodes: [
        { id: 'n1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'd1', vpas: [vpa1, vpa2] } },
        { id: 'n2', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'd2' } },
      ] as any,
    });

    useFlowStore.getState().addOrUpdateSavedVpa({ ...vpa1, maxReplicas: 11 });
    let state = useFlowStore.getState();
    expect(state.savedVpas).toHaveLength(1);
    expect(state.savedVpas[0]).toMatchObject({ id: 'v1', maxReplicas: 11 });
    const updatedNodeVpas = state.nodes[0].data.vpas as any[];
    expect(updatedNodeVpas[0]).toMatchObject({ id: 'v1', maxReplicas: 11 });
    expect(updatedNodeVpas[1]).toBe(vpa2);
    expect(state.nodes[1].data.vpas).toBeUndefined();

    useFlowStore.getState().addOrUpdateSavedVpa({ ...vpa2, maxReplicas: 8 });
    state = useFlowStore.getState();
    expect(state.savedVpas).toHaveLength(2);

    useFlowStore.getState().deleteSavedVpa('v1');
    state = useFlowStore.getState();
    expect(state.savedVpas.map((vpa) => vpa.id)).toEqual(['v2']);
    expect((state.nodes[0].data.vpas as any[]).map((vpa) => vpa.id)).toEqual(['v2']);
    expect(state.nodes[1].data.vpas).toBeUndefined();
  });

  it('normalizes resource limits and syncs them with referencing nodes', () => {
    const limit1 = { id: 'rl1', name: 'Limit One', cpuLimit: '500m' } as any;
    useFlowStore.setState({
      nodes: [
        {
          id: 'rn1',
          type: 'Deployment',
          position: { x: 0, y: 0 },
          data: { label: 'd1', resourceLimitItemId: 'rl1' },
        },
        {
          id: 'rn2',
          type: 'Deployment',
          position: { x: 0, y: 0 },
          data: { label: 'd2', resourceLimits: [{ id: 'rl1', name: 'Old Limit' }] },
        },
        { id: 'rn3', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'd3' } },
      ] as any,
    });

    useFlowStore.getState().setSavedResourceLimits([
      { id: 'rl1', name: 'Limit One', requestCpu: '100m', requestMemory: '128Mi' } as any,
    ]);
    let state = useFlowStore.getState();
    expect(state.savedResourceLimits[0]).toMatchObject({
      cpuRequest: '100m',
      memoryRequest: '128Mi',
    });

    useFlowStore.getState().addOrUpdateSavedResourceLimit({ ...limit1, cpuRequest: '300m' });
    state = useFlowStore.getState();
    expect(state.savedResourceLimits[0]).toMatchObject({ cpuRequest: '300m', cpuLimit: '500m' });
    expect(state.nodes[0].data.resourceLimitItemId).toBe('rl1');
    expect((state.nodes[0].data.resourceLimits as any[])[0]).toMatchObject({ cpuRequest: '300m' });
    expect((state.nodes[1].data.resourceLimits as any[])[0]).toMatchObject({ id: 'rl1' });
    expect(state.nodes[2].data.resourceLimits).toBeUndefined();

    useFlowStore.getState().addOrUpdateSavedResourceLimit({
      id: 'rl2',
      name: 'Limit Two',
      cpuRequest: '400m',
    } as any);
    state = useFlowStore.getState();
    expect(state.savedResourceLimits.map((limit) => limit.id)).toEqual(['rl1', 'rl2']);

    useFlowStore.getState().deleteSavedResourceLimit('rl1');
    state = useFlowStore.getState();
    expect(state.savedResourceLimits.map((limit) => limit.id)).toEqual(['rl2']);
    expect(state.nodes[0].data.resourceLimitItemId).toBeUndefined();
    expect(state.nodes[0].data.resourceLimits).toEqual([]);
    expect(state.nodes[1].data.resourceLimitItemId).toBeUndefined();
    expect(state.nodes[2].data.resourceLimitItemId).toBeUndefined();
  });

  it('tolerates missing saved-resource arrays during add, update, and delete', () => {
    useFlowStore.setState({
      nodes: [],
      savedConfigMaps: undefined,
      savedSecrets: undefined,
      savedHpas: undefined,
      savedVpas: undefined,
      savedResourceLimits: undefined,
    } as any);

    useFlowStore.getState().addOrUpdateSavedConfigMap({ id: 'cm1', name: 'CM' } as any);
    useFlowStore.setState({ savedConfigMaps: undefined as any });
    useFlowStore.getState().deleteSavedConfigMap('cm1');
    expect(useFlowStore.getState().savedConfigMaps).toEqual([]);

    useFlowStore.setState({ savedSecrets: undefined as any });
    useFlowStore.getState().addOrUpdateSavedSecret({ id: 'sec1', name: 'Secret' } as any);
    useFlowStore.setState({ savedSecrets: undefined as any });
    useFlowStore.getState().deleteSavedSecret('sec1');
    expect(useFlowStore.getState().savedSecrets).toEqual([]);

    useFlowStore.setState({ savedHpas: undefined as any });
    useFlowStore.getState().addOrUpdateSavedHpa({ id: 'h1', name: 'HPA' } as any);
    useFlowStore.setState({ savedHpas: undefined as any });
    useFlowStore.getState().deleteSavedHpa('h1');
    expect(useFlowStore.getState().savedHpas).toEqual([]);

    useFlowStore.setState({ savedVpas: undefined as any });
    useFlowStore.getState().addOrUpdateSavedVpa({ id: 'v1', name: 'VPA' } as any);
    useFlowStore.setState({ savedVpas: undefined as any });
    useFlowStore.getState().deleteSavedVpa('v1');
    expect(useFlowStore.getState().savedVpas).toEqual([]);

    useFlowStore.setState({ savedResourceLimits: undefined as any });
    useFlowStore.getState().addOrUpdateSavedResourceLimit({ id: 'rl1', name: 'Limit' } as any);
    useFlowStore.setState({ savedResourceLimits: undefined as any });
    useFlowStore.getState().deleteSavedResourceLimit('rl1');
    expect(useFlowStore.getState().savedResourceLimits).toEqual([]);
  });

  it('preserves sibling entries when updating one saved item in multi-item libraries', () => {
    const hpa1 = { id: 'h1', name: 'HPA One', maxReplicas: 3 } as any;
    const hpa2 = { id: 'h2', name: 'HPA Two', maxReplicas: 4 } as any;
    useFlowStore.setState({ savedHpas: [hpa1, hpa2], nodes: [] });
    useFlowStore.getState().addOrUpdateSavedHpa({ ...hpa1, maxReplicas: 9 });
    expect(useFlowStore.getState().savedHpas[1].id).toBe('h2');

    const vpa1 = { id: 'v1', name: 'VPA One', maxReplicas: 3 } as any;
    const vpa2 = { id: 'v2', name: 'VPA Two', maxReplicas: 4 } as any;
    useFlowStore.setState({ savedVpas: [vpa1, vpa2], nodes: [] });
    useFlowStore.getState().addOrUpdateSavedVpa({ ...vpa1, maxReplicas: 11 });
    expect(useFlowStore.getState().savedVpas[1].id).toBe('v2');

    const rl1 = { id: 'rl1', name: 'Limit One', cpuLimit: '500m' } as any;
    const rl2 = { id: 'rl2', name: 'Limit Two', cpuLimit: '800m' } as any;
    useFlowStore.setState({ savedResourceLimits: [rl1, rl2], nodes: [] });
    useFlowStore.getState().addOrUpdateSavedResourceLimit({ ...rl1, cpuRequest: '300m' });
    expect(useFlowStore.getState().savedResourceLimits[1].id).toBe('rl2');
  });
});
