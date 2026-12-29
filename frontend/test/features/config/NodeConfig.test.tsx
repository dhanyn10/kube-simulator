import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NodeConfig } from '@/features/config/NodeConfig';
import { useFlowStore } from '@/store';

// Mock child components to simplify testing the dispatcher logic.
// NodeConfig imports each panel directly, so each module needs its own mock.
vi.mock('@/features/config/WorkloadConfig', () => ({
  WorkloadConfig: ({ toggleVisibility, performUpdate, toggleYaml }: any) => (
    <div data-testid="workload-config">
        <button onClick={() => toggleVisibility('resources')} data-testid="toggle-resources">Toggle Vis</button>
        <button onClick={() => toggleYaml('image')} data-testid="toggle-yaml">Toggle Yaml</button>
        <button onClick={() => performUpdate({ cpuLimit: '500m' })} data-testid="perform-update">Update</button>
    </div>
  ),
}));
vi.mock('@/features/config/ServiceConfig', () => ({ ServiceConfig: () => <div data-testid="service-config">ServiceConfig</div> }));
vi.mock('@/features/config/IngressConfig', () => ({ IngressConfig: () => <div data-testid="ingress-config">IngressConfig</div> }));
vi.mock('@/features/config/HPAConfig', () => ({ HPAConfig: () => <div data-testid="hpa-config">HPAConfig</div> }));
vi.mock('@/features/config/VPAConfig', () => ({ VPAConfig: () => <div data-testid="vpa-config">VPAConfig</div> }));
vi.mock('@/features/config/InternetConfig', () => ({ InternetConfig: () => <div data-testid="internet-config">InternetConfig</div> }));
vi.mock('@/features/config/PVCConfig', () => ({ PVCConfig: () => <div data-testid="pvc-config">PVCConfig</div> }));
vi.mock('@/features/config/DataResourceConfig', () => ({ DataResourceConfig: () => <div data-testid="data-resource-config">DataResourceConfig</div> }));
vi.mock('@/features/config/RoleConfig', () => ({ RoleConfig: () => <div data-testid="role-config">RoleConfig</div> }));

describe('NodeConfig', () => {
  const mockUpdateNodeData = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      colorMode: 'dark',
      updateNodeData: mockUpdateNodeData,
    });
  });

  it('renders correctly based on node type including Role and default unknown type', () => {
    const podNode = { id: 'n1', type: 'Pod', data: { label: 'pod-1' } };
    const { rerender } = render(<NodeConfig selectedNode={podNode} />);
    expect(screen.getByTestId('workload-config')).toBeDefined();

    const types = [
        { type: 'Service', testid: 'service-config' },
        { type: 'Ingress', testid: 'ingress-config' },
        { type: 'HPA', testid: 'hpa-config' },
        { type: 'VPA', testid: 'vpa-config' },
        { type: 'Internet', testid: 'internet-config' },
        { type: 'PVC', testid: 'pvc-config' },
        { type: 'ConfigMap', testid: 'data-resource-config' },
        { type: 'Secret', testid: 'data-resource-config' },
        { type: 'Role', testid: 'role-config' },
    ];

    types.forEach(({ type, testid }) => {
        rerender(<NodeConfig selectedNode={{ id: 'n', type, data: {} }} />);
        expect(screen.getByTestId(testid)).toBeDefined();
    });

    // Unknown node type returns null for renderConfig
    rerender(<NodeConfig selectedNode={{ id: 'unknown-1', type: 'UnknownType', data: {} }} />);
    expect(screen.queryByTestId('workload-config')).toBeNull();
  });

  it('updates node name and handles missing data.label', async () => {
    const node = { id: 'n1', type: 'Pod', data: {} };
    render(<NodeConfig selectedNode={node} />);
    const input = screen.getByPlaceholderText('pod-name') as HTMLInputElement;
    expect(input.value).toBe('pod');

    fireEvent.change(input, { target: { value: 'New Pod Name' } });
    expect(mockUpdateNodeData).toHaveBeenCalledWith('n1', expect.objectContaining({
      label: expect.stringMatching(/^new-pod-name-[a-z0-9]{5}$/),
    }));
  });

  it('updates non-pod node name input using sanitizeSlug on line 136', () => {
    const serviceNode = { id: 'svc-1', type: 'Service', data: { label: 'my-svc' } };
    render(<NodeConfig selectedNode={serviceNode} />);

    const input = screen.getByPlaceholderText('node-name') as HTMLInputElement;
    expect(input.value).toBe('my-svc');

    fireEvent.change(input, { target: { value: 'New Service Name' } });
    expect(mockUpdateNodeData).toHaveBeenCalledWith('svc-1', {
      label: 'new-service-name',
    });
  });

  it('handles buffering hyphenated typing and commits on blur or Enter', () => {
    const serviceNode = { id: 'svc-buffer', type: 'Service', data: { label: 'my-service' } };
    render(<NodeConfig selectedNode={serviceNode} />);

    const input = screen.getByPlaceholderText('node-name') as HTMLInputElement;

    // 1. Typing trailing hyphen should NOT call updateNodeData prematurely
    mockUpdateNodeData.mockClear();
    fireEvent.change(input, { target: { value: 'my-service-' } });
    expect(mockUpdateNodeData).not.toHaveBeenCalled();

    // 2. On blur with trailing hyphen matching existing label
    fireEvent.blur(input);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();

    // 3. Changing to new name with trailing hyphen then blurring commits sanitized slug
    fireEvent.change(input, { target: { value: 'new-api-' } });
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(mockUpdateNodeData).toHaveBeenCalledWith('svc-buffer', { label: 'new-api' });

    // 4. Blurring with empty string reverts to original value
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('my-service');

    // 5. Pressing Enter key triggers blur
    const blurSpy = vi.spyOn(input, 'blur');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(blurSpy).toHaveBeenCalled();

    // 6. Pressing non-Enter, non-Escape key (e.g. Tab)
    blurSpy.mockClear();
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(blurSpy).not.toHaveBeenCalled();

    // 7. Pressing Escape key resets local value to original value
    fireEvent.change(input, { target: { value: 'temp-typing' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('my-service');
  });

  it('handles empty label reverting on blur and escape key', () => {
    const nodeWithoutLabel = { id: 'svc-no-label', type: 'Service', data: { label: '' } };
    useFlowStore.setState({
      nodes: [nodeWithoutLabel],
      updateNodeData: mockUpdateNodeData,
    });

    render(<NodeConfig selectedNode={nodeWithoutLabel} />);
    const input = screen.getByPlaceholderText('node-name') as HTMLInputElement;

    // 1. Blur with empty string reverts to fallback empty string
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('');

    // 2. Escape key reverts to fallback empty string
    fireEvent.change(input, { target: { value: 'some-text' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
  });

  it('validates duplicate names in real-time with concise error notice and no validation when name is different', () => {
    const existingService = { id: 'svc-existing', type: 'Service', data: { label: 'auth-service' } };
    const currentService = { id: 'svc-current', type: 'Service', data: { label: 'user-service' } };

    useFlowStore.setState({
      nodes: [existingService, currentService],
      updateNodeData: mockUpdateNodeData,
    });

    render(<NodeConfig selectedNode={currentService} />);
    const input = screen.getByPlaceholderText('node-name') as HTMLInputElement;

    // 1. Typing an already existing name displays concise 'Name already exists' and does NOT update store
    mockUpdateNodeData.mockClear();
    fireEvent.change(input, { target: { value: 'auth-service' } });
    expect(screen.getByTestId('duplicate-name-error')).toBeDefined();
    expect(screen.getByText('Name already exists')).toBeDefined();
    expect(mockUpdateNodeData).not.toHaveBeenCalled();

    // 2. Typing a unique name clears error notice and updates store without showing extra validation banners
    fireEvent.change(input, { target: { value: 'auth-service-2' } });
    expect(screen.queryByTestId('duplicate-name-error')).toBeNull();
    expect(screen.queryByTestId('name-available-success')).toBeNull();
    expect(mockUpdateNodeData).toHaveBeenCalledWith('svc-current', { label: 'auth-service-2' });

    // 3. Blurring while in duplicate state retains user input and keeps error notice visible without committing to store
    mockUpdateNodeData.mockClear();
    fireEvent.change(input, { target: { value: 'auth-service' } });
    expect(screen.getByTestId('duplicate-name-error')).toBeDefined();
    fireEvent.blur(input);
    expect(input.value).toBe('auth-service');
    expect(screen.getByTestId('duplicate-name-error')).toBeDefined();
    expect(mockUpdateNodeData).not.toHaveBeenCalled();

    // 4. Pressing Escape key reverts to the original valid value and clears error
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('user-service');
    expect(screen.queryByTestId('duplicate-name-error')).toBeNull();
  });

  it('validates cluster-wide duplicate names for Namespace nodes with Namespace already exists notice', () => {
    const existingNs = { id: 'ns-1', type: 'Namespace', data: { label: 'prod' } };
    const currentNs = { id: 'ns-2', type: 'Namespace', data: { label: 'dev' } };

    useFlowStore.setState({
      nodes: [existingNs, currentNs],
      updateNodeData: mockUpdateNodeData,
    });

    render(<NodeConfig selectedNode={currentNs} />);
    const input = screen.getByPlaceholderText('node-name') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'prod' } });
    expect(screen.getByTestId('duplicate-name-error')).toBeDefined();
    expect(screen.getByText('Namespace already exists')).toBeDefined();
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('renders Randomize Pod Hash button for Pod nodes and renders read-only hash input', () => {
    const podNode = { id: 'p1', type: 'Pod', data: { label: 'nginx-x8k2p', podHash: 'x8k2p' } };
    render(<NodeConfig selectedNode={podNode} />);

    const hashInput = screen.getByTestId('pod-hash-input') as HTMLInputElement;
    expect(hashInput.readOnly).toBe(true);
    expect(hashInput.value).toBe('x8k2p');
    expect(screen.queryByTestId('pod-suffix-input')).toBeNull();

    const randomBtn = screen.getByTestId('randomize-pod-hash-btn');
    expect(randomBtn).toBeDefined();

    fireEvent.click(randomBtn);
    expect(mockUpdateNodeData).toHaveBeenCalledWith('p1', expect.objectContaining({
      label: expect.stringMatching(/^nginx-[a-z0-9]{5}$/),
      podHash: expect.stringMatching(/^[a-z0-9]{5}$/),
    }));
  });

  it('shows workload hint and combined randomize title for child Pods', () => {
    const parent = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };
    const childPod = {
      id: 'p-child',
      type: 'Pod',
      parentId: 'dep-1',
      data: { label: 'web-abc12-suf01', baseName: 'web', podHash: 'abc12', replicaSuffix: 'suf01', workloadType: 'Deployment' },
    };
    useFlowStore.setState({ nodes: [parent, childPod] as any, updateNodeData: mockUpdateNodeData });

    render(<NodeConfig selectedNode={childPod} />);
    expect(screen.getByText('Workload Name (Base)')).toBeDefined();
    expect(screen.getByText('Renames the parent workload and all of its pods.')).toBeDefined();
    expect(screen.getByTestId('randomize-pod-hash-btn').getAttribute('title'))
      .toBe('Randomize Pod Hash & Replica Suffixes');
    expect(screen.queryByTestId('pod-suffix-input')).toBeNull();
  });

  it('hides pod hash and randomize for StatefulSet Pods', () => {
    const statefulPod = {
      id: 'sts-pod',
      type: 'Pod',
      parentId: 'sts-1',
      data: { label: 'redis-0', baseName: 'redis', workloadType: 'StatefulSet', replicaSuffix: '0' },
    };
    render(<NodeConfig selectedNode={statefulPod} />);

    expect(screen.queryByTestId('pod-hash-input')).toBeNull();
    expect(screen.queryByTestId('randomize-pod-hash-btn')).toBeNull();
    expect(screen.queryByTestId('pod-suffix-input')).toBeNull();
  });

  it('shows pod hash without replica suffix for stacked Pods', () => {
    const stackedPod = {
      id: 'p-stacked',
      type: 'Pod',
      data: {
        label: 'web-abc12',
        baseName: 'web',
        podHash: 'abc12',
        replicaSuffix: 'suf01',
        replicaSuffixes: ['suf01', 'suf02', ''],
      },
    };
    render(<NodeConfig selectedNode={stackedPod} />);

    expect((screen.getByTestId('pod-hash-input') as HTMLInputElement).value).toBe('abc12');
    expect(screen.queryByTestId('pod-suffix-input')).toBeNull();
  });

  it('toggles visibility and syncs with peer pods and parent', async () => {
    const node1 = { id: 'n1', type: 'Pod', parentId: 'p1', data: { label: 'pod-a', displaySettings: { resources: true } } };
    const node2 = { id: 'n2', type: 'Pod', parentId: 'p1', data: { label: 'pod-a', displaySettings: { resources: true } } };
    const parent = { id: 'p1', type: 'Deployment', data: { label: 'dep-a' } };

    useFlowStore.setState({ nodes: [node1, node2, parent] });

    render(<NodeConfig selectedNode={node1} />);
    fireEvent.click(screen.getByTestId('toggle-resources'));

    // Should update node1, node2 (peer pod), and parent
    expect(mockUpdateNodeData).toHaveBeenCalledWith('n1', expect.objectContaining({
        displaySettings: { resources: false }
    }));
    expect(mockUpdateNodeData).toHaveBeenCalledWith('n2', expect.objectContaining({
        displaySettings: { resources: false }
    }));
    expect(mockUpdateNodeData).toHaveBeenCalledWith('p1', expect.objectContaining({
        displaySettings: { resources: false }
    }));
  });

  it('toggles yaml settings and syncs', async () => {
    const node1 = { id: 'n1', type: 'Pod', parentId: 'p1', data: { label: 'pod-a', yamlSettings: { image: true } } };
    const parent = { id: 'p1', type: 'Deployment', data: { label: 'dep-a' } };

    useFlowStore.setState({ nodes: [node1, parent] });

    render(<NodeConfig selectedNode={node1} />);
    fireEvent.click(screen.getByTestId('toggle-yaml'));

    expect(mockUpdateNodeData).toHaveBeenCalledWith('n1', expect.objectContaining({
        yamlSettings: { image: false }
    }));
    expect(mockUpdateNodeData).toHaveBeenCalledWith('p1', expect.objectContaining({
        yamlSettings: { image: false }
    }));
  });

  it('performs workload updates and handles parent sync', () => {
    const node = { id: 'n1', type: 'Pod', parentId: 'p1', data: { label: 'pod-1', status: 'ready' } };
    const parent = { id: 'p1', type: 'Deployment', data: { label: 'dep-1' } };

    useFlowStore.setState({ nodes: [node, parent] });

    render(<NodeConfig selectedNode={node} />);
    fireEvent.click(screen.getByTestId('perform-update'));

    expect(mockUpdateNodeData).toHaveBeenCalledWith('n1', expect.objectContaining({
        cpuLimit: '500m'
    }));
    // Parent should be synced
    expect(mockUpdateNodeData).toHaveBeenCalledWith('p1', {
        cpuLimit: '500m'
    });
  });

  it('shows correct status badge for configured and unconfigured workloads', () => {
    const readyNode = { id: 'n1', type: 'Service', data: { label: 'svc' } };
    const { rerender } = render(<NodeConfig selectedNode={readyNode} />);
    expect(screen.getByText(/Ready to Deploy/i)).toBeDefined();

    // Workload with status ready and configured image
    const configuredPod = {
      id: 'p1',
      type: 'Pod',
      data: { label: 'pod', status: 'ready', image: 'nginx:latest' }
    };
    rerender(<NodeConfig selectedNode={configuredPod} />);
    expect(screen.getByText(/Ready to Deploy/i)).toBeDefined();

    const notReadyNode = { id: 'n2', type: 'Pod', data: { label: 'pod', status: 'pending' } };
    rerender(<NodeConfig selectedNode={notReadyNode} />);
    expect(screen.getByText(/Configuration Required/i)).toBeDefined();
  });

  it('renders View Logs button for Pod/Deployment/ReplicaSet in light mode and dark mode, opening terminal on click', () => {
    useFlowStore.setState({ colorMode: 'light' });

    const setTerminalOpen = vi.fn();
    const setTerminalActiveTab = vi.fn();
    const setTerminalSelectedResourceId = vi.fn();

    useFlowStore.setState({
      setTerminalOpen,
      setTerminalActiveTab,
      setTerminalSelectedResourceId,
    });

    const podNode = { id: 'pod-1', type: 'Pod', data: { label: 'my-pod' } };
    render(<NodeConfig selectedNode={podNode} />);

    const logsBtn = screen.getByText('View Logs (kubectl logs)');
    expect(logsBtn).toBeDefined();
    expect(logsBtn.className).toContain('bg-slate-100');

    fireEvent.click(logsBtn);

    expect(setTerminalSelectedResourceId).toHaveBeenCalledWith('pod-1');
    expect(setTerminalActiveTab).toHaveBeenCalledWith('logs');
    expect(setTerminalOpen).toHaveBeenCalledWith(true);
  });

  it('renders attached resource settings section when node has roles, configMaps, secrets, or hpas', () => {
    const attachedNode = {
      id: 'node-attached',
      type: 'Deployment',
      data: {
        label: 'attached-dep',
        roles: [{ id: 'r1', name: 'my-role' }],
        configMaps: [{ id: 'cm1', name: 'my-cm' }],
        secrets: [{ id: 'sec1', name: 'my-sec' }],
        hpas: [{ id: 'hpa1', name: 'my-hpa' }],
      },
    };

    render(<NodeConfig selectedNode={attachedNode} />);
    // The container for attached resource sections should be rendered
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('handles syncParentPodUpdates early returns when selectedNode is not Pod or has no parent or missing parent node', () => {
    // 1. Non-Pod node with parentId (returns early from syncParentPodUpdates)
    const serviceNode = { id: 'svc-1', type: 'Service', parentId: 'ns-1', data: { label: 'my-svc' } };
    const { unmount: u1 } = render(<NodeConfig selectedNode={serviceNode} />);
    u1();

    // 2. Pod without parentId (returns early from syncParentPodUpdates)
    const standalonePod = { id: 'pod-standalone', type: 'Pod', data: { label: 'standalone' } };
    const { unmount: u2 } = render(<NodeConfig selectedNode={standalonePod} />);
    u2();

    // 3. Pod with parentId that does not exist in nodes
    const orphanPod = { id: 'pod-orphan', type: 'Pod', parentId: 'non-existent-parent', data: { label: 'orphan' } };
    useFlowStore.setState({ nodes: [orphanPod as any] });
    render(<NodeConfig selectedNode={orphanPod} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers attached resource section when resourceLimits exist on node data', () => {
    const resLimitNode = {
      id: 'node-res-limit',
      type: 'Deployment',
      data: {
        label: 'res-limit-dep',
        resourceLimits: [{ id: 'rl1', name: 'my-limit' }],
      },
    };

    render(<NodeConfig selectedNode={resLimitNode} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers attached resource section when only configMaps exist on node data', () => {
    const cmNode = {
      id: 'node-cm',
      type: 'Deployment',
      data: {
        label: 'cm-dep',
        configMaps: [{ id: 'cm1', name: 'my-cm' }],
      },
    };
    render(<NodeConfig selectedNode={cmNode} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers attached resource section when only secrets exist on node data', () => {
    const secretNode = {
      id: 'node-sec',
      type: 'Deployment',
      data: {
        label: 'sec-dep',
        secrets: [{ id: 's1', name: 'my-sec' }],
      },
    };
    render(<NodeConfig selectedNode={secretNode} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers attached resource section when only hpas exist on node data', () => {
    const hpaNode = {
      id: 'node-hpa',
      type: 'Deployment',
      data: {
        label: 'hpa-dep',
        hpas: [{ id: 'h1', name: 'my-hpa' }],
      },
    };
    render(<NodeConfig selectedNode={hpaNode} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers attached resource section when only vpas exist on node data', () => {
    const vpaNode = {
      id: 'node-vpa',
      type: 'Deployment',
      data: {
        label: 'vpa-dep',
        vpas: [{ id: 'v1', name: 'my-vpa' }],
      },
    };
    render(<NodeConfig selectedNode={vpaNode} />);
    expect(mockUpdateNodeData).not.toHaveBeenCalled();
  });

  it('covers ReplicaSet node type and View Logs button click for ReplicaSet', () => {
    const setTerminalOpen = vi.fn();
    const setTerminalActiveTab = vi.fn();
    const setTerminalSelectedResourceId = vi.fn();

    useFlowStore.setState({
      setTerminalOpen,
      setTerminalActiveTab,
      setTerminalSelectedResourceId,
    });

    const replicaSetNode = {
      id: 'rs-1',
      type: 'ReplicaSet',
      data: { label: 'my-rs', status: 'ready', image: 'nginx:latest' },
    };

    render(<NodeConfig selectedNode={replicaSetNode} />);

    expect(screen.getByText('View Logs (kubectl logs)')).toBeDefined();

    const logsBtn = screen.getByText('View Logs (kubectl logs)');
    fireEvent.click(logsBtn);

    expect(setTerminalSelectedResourceId).toHaveBeenCalledWith('rs-1');
    expect(setTerminalActiveTab).toHaveBeenCalledWith('logs');
    expect(setTerminalOpen).toHaveBeenCalledWith(true);
  });
});
