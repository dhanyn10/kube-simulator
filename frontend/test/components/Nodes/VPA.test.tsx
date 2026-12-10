import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { VPANode } from '@/components/Nodes/VPA';
import { useFlowStore } from '@/store';

vi.mock('@/components/Nodes/BaseNode', () => ({
  BaseNode: ({ children, title }: any) => (
    <div data-testid="base-node">
      <span>{title}</span>
      {children}
    </div>
  ),
}));

const makeVpaNode = () => ({
  id: 'vpa1',
  type: 'VPA',
  data: { label: 'My VPA', updateMode: 'Auto' },
});

const nodeProps = () => ({ id: 'vpa1', type: 'VPA', data: makeVpaNode().data } as any);

const renderNode = () =>
  render(
    <ReactFlowProvider>
      <VPANode {...nodeProps()} />
    </ReactFlowProvider>
  );

describe('VPANode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark', nodes: [makeVpaNode()], edges: [] });
  });

  it('renders the update mode and a not-connected warning', () => {
    renderNode();

    expect(screen.getByText('VPA')).toBeDefined();
    expect(screen.getByText('mode:')).toBeDefined();
    expect(screen.getByText('Auto')).toBeDefined();
    expect(screen.getByText(/Not connected to a workload/)).toBeDefined();
    expect(screen.queryByText('rec CPU:')).toBeNull();
  });

  it('renders recommendation values from the connected workload', () => {
    const dep = {
      id: 'dep1',
      type: 'Deployment',
      data: {
        label: 'My Dep',
        vpaRecommendedCpu: '250m',
        vpaRecommendedMemory: '256Mi',
        vpaSampleCount: 7,
      },
    };
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [makeVpaNode(), dep],
      edges: [{ id: 'e1', source: 'vpa1', target: 'dep1' }],
    });

    render(
      <ReactFlowProvider>
        <VPANode {...nodeProps()} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('rec CPU:')).toBeDefined();
    expect(screen.getByText('250m')).toBeDefined();
    expect(screen.getByText('256Mi')).toBeDefined();
    expect(screen.getByText('7')).toBeDefined();
    expect(screen.queryByText(/Not connected to a workload/)).toBeNull();
  });

  it('shows em dashes and zero samples when the target has no recommendation yet', () => {
    const dep = { id: 'dep1', type: 'Deployment', data: { label: 'My Dep' } };
    useFlowStore.setState({
      colorMode: 'light',
      nodes: [makeVpaNode(), dep],
      edges: [{ id: 'e1', source: 'vpa1', target: 'dep1' }],
    });

    render(
      <ReactFlowProvider>
        <VPANode {...nodeProps()} />
      </ReactFlowProvider>
    );

    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('0')).toBeDefined();
  });
});
