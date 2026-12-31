import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { VPANode } from '@/features/nodes/VPA';
import { useFlowStore } from '@/store';

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    Handle: ({ isValidConnection, id }: any) => (
      <button
        type="button"
        data-testid={`handle-${id}`}
        onClick={() => {
          if (!isValidConnection) return;
          (globalThis as any).__vpaConnectionResults = {
            deployment: isValidConnection({ target: 'dep1' }),
            statefulSet: isValidConnection({ target: 'sts1' }),
            replicaSet: isValidConnection({ target: 'rs1' }),
            pod: isValidConnection({ target: 'pod1' }),
            missing: isValidConnection({ target: 'missing' }),
          };
        }}
      />
    ),
  };
});

vi.mock('@/features/nodes/BaseNode', () => ({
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

  it('defaults update mode, uses the workload id as label, and validates handle connections', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'vpa1', type: 'VPA', data: { label: 'My VPA' } } as any,
        { id: 'dep1', type: 'Deployment', data: {} } as any,
        { id: 'sts1', type: 'StatefulSet', data: {} } as any,
        { id: 'rs1', type: 'ReplicaSet', data: {} } as any,
        { id: 'pod1', type: 'Pod', data: { label: 'Pod' } } as any,
      ],
      edges: [{ id: 'e1', source: 'dep1', target: 'vpa1' } as any],
    });

    render(
      <ReactFlowProvider>
        <VPANode {...({ id: 'vpa1', type: 'VPA', data: { label: 'My VPA' } } as any)} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Off')).toBeDefined();
    expect(screen.getByText('dep1')).toBeDefined();

    fireEvent.click(screen.getByTestId('handle-bottom-s'));
    expect((globalThis as any).__vpaConnectionResults).toEqual({
      deployment: true,
      statefulSet: true,
      replicaSet: true,
      pod: false,
      missing: false,
    });
  });

  it('renders the warning when connected to a non-scalable node', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        makeVpaNode(),
        { id: 'pod1', type: 'Pod', data: { label: 'Pod' } } as any,
      ],
      edges: [{ id: 'e1', source: 'vpa1', target: 'pod1' } as any],
    });

    renderNode();

    expect(screen.getByText(/Not connected to a workload/)).toBeDefined();
  });

  it('renders the warning when the connected node has no type', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        makeVpaNode(),
        { id: 'untyped', data: { label: 'Untyped' } } as any,
      ],
      edges: [{ id: 'e1', source: 'vpa1', target: 'untyped' } as any],
    });

    renderNode();

    expect(screen.getByText(/Not connected to a workload/)).toBeDefined();
  });
});
