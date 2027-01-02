import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VPAConfig } from '@/features/config/VPAConfig';
import { useFlowStore } from '@/store';

const vpaNode = {
  id: 'vpa1',
  type: 'VPA',
  data: { label: 'My VPA', updateMode: 'Off' },
};

const performUpdate = vi.fn();

const renderConfig = () =>
  render(<VPAConfig selectedNode={vpaNode} performUpdate={performUpdate} />);

describe('VPAConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [vpaNode],
      edges: [],
      colorMode: 'dark',
    });
  });

  it('shows NOT CONNECTED and the CRD note when no workload is connected', () => {
    renderConfig();

    expect(screen.getByText('NOT CONNECTED')).toBeDefined();
    expect(screen.getByText('Requires VPA CRDs')).toBeDefined();
    expect(screen.queryByText('Recommendation (simulation)')).toBeNull();
  });

  it('shows the connected target and recommendation values from the workload', () => {
    const dep = {
      id: 'dep1',
      type: 'Deployment',
      data: {
        label: 'My Dep',
        vpaRecommendedCpu: '250m',
        vpaRecommendedMemory: '256Mi',
        vpaSampleCount: 12,
      },
    };
    useFlowStore.setState({
      nodes: [vpaNode, dep],
      edges: [{ id: 'e1', source: 'vpa1', target: 'dep1' }],
    });

    renderConfig();

    expect(screen.getByText('TARGETS MY DEP')).toBeDefined();
    expect(screen.getByText('Recommendation (simulation)')).toBeDefined();
    expect(screen.getByText('CPU: 250m')).toBeDefined();
    expect(screen.getByText('Mem: 256Mi')).toBeDefined();
    expect(screen.getByText(/Samples: 12/)).toBeDefined();
    expect(screen.getByText(/Recommendation only — pod requests are not changed/)).toBeDefined();
  });

  it('shows the update-mode hint for Auto mode', () => {
    const autoNode = { id: 'vpa1', type: 'VPA', data: { label: 'My VPA', updateMode: 'Auto' } };
    const dep = { id: 'dep1', type: 'Deployment', data: { label: 'My Dep' } };
    useFlowStore.setState({
      nodes: [autoNode, dep],
      edges: [{ id: 'e1', source: 'vpa1', target: 'dep1' }],
    });

    render(<VPAConfig selectedNode={autoNode} performUpdate={performUpdate} />);
    expect(screen.getByText(/Simulation continuously applies recommendations/)).toBeDefined();
  });

  it('falls back to em dashes when the workload has no recommendation yet', () => {
    const dep = { id: 'dep1', type: 'Deployment', data: { label: 'My Dep' } };
    useFlowStore.setState({
      nodes: [vpaNode, dep],
      edges: [{ id: 'e1', source: 'vpa1', target: 'dep1' }],
    });

    renderConfig();

    expect(screen.getByText('CPU: —')).toBeDefined();
    expect(screen.getByText('Mem: —')).toBeDefined();
  });

  it('updates the node updateMode when a mode is selected', () => {
    renderConfig();

    fireEvent.click(screen.getByText('Auto'));
    expect(performUpdate).toHaveBeenCalledWith({ updateMode: 'Auto' });

    fireEvent.click(screen.getByText('Recreate'));
    expect(performUpdate).toHaveBeenCalledWith({ updateMode: 'Recreate' });
  });

  it('targets StatefulSet/ReplicaSet and falls back to node id without a label', () => {
    const ss = { id: 'ss-1', type: 'StatefulSet', data: {} };
    useFlowStore.setState({
      nodes: [vpaNode, ss],
      edges: [{ id: 'e1', source: 'vpa1', target: 'ss-1' }],
    });

    renderConfig();
    expect(screen.getByText('TARGETS SS-1')).toBeDefined();
  });

  it('does not treat a non-workload neighbour as a target', () => {
    const pod = { id: 'pod1', type: 'Pod', data: { label: 'Pod' } };
    useFlowStore.setState({
      nodes: [vpaNode, pod],
      edges: [{ id: 'e1', source: 'vpa1', target: 'pod1' }],
    });

    renderConfig();
    expect(screen.getByText('NOT CONNECTED')).toBeDefined();
  });

  it('resolves the workload when the VPA is the edge target', () => {
    const dep = { id: 'dep1', type: 'Deployment', data: { label: 'My Dep' } };
    useFlowStore.setState({
      nodes: [vpaNode, dep],
      edges: [{ id: 'e1', source: 'dep1', target: 'vpa1' }],
    });

    renderConfig();
    expect(screen.getByText('TARGETS MY DEP')).toBeDefined();
  });

  it('ignores a connected node without a type', () => {
    const untyped = { id: 'untyped', type: undefined, data: { label: 'No Type' } };
    useFlowStore.setState({
      nodes: [vpaNode, untyped],
      edges: [{ id: 'e1', source: 'vpa1', target: 'untyped' }],
    });

    renderConfig();
    expect(screen.getByText('NOT CONNECTED')).toBeDefined();
  });

  it('defaults to Off when the node has no update mode', () => {
    const noModeNode = { id: 'vpa1', type: 'VPA', data: { label: 'My VPA' } };
    useFlowStore.setState({ nodes: [noModeNode], edges: [], colorMode: 'dark' });

    render(<VPAConfig selectedNode={noModeNode} performUpdate={performUpdate} />);
    expect(screen.getByText('Off')).toBeDefined();
  });
});
