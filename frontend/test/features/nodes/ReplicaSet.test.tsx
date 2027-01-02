import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReplicaSetNode } from '@/features/nodes/ReplicaSet';
import { useFlowStore } from '@/store';
import '@testing-library/jest-dom';

// Mock @xyflow/react
vi.mock('@xyflow/react', () => ({
  NodeResizer: ({ minWidth, minHeight }: any) => (
    <div data-testid="node-resizer" data-min-width={minWidth} data-min-height={minHeight} />
  ),
  Handle: () => <div data-testid="handle" />,
  Position: { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' },
}));

describe('ReplicaSetNode', () => {
  const defaultProps = {
    id: '1',
    data: { label: 'test-rs', replicas: 1 },
    selected: false,
    zIndex: 0,
    isConnectable: true,
    xPos: 0,
    yPos: 0,
    dragging: false,
    type: 'replicaSet',
  } as any;

  it('uses the child-aware minimum width on the resize handle', () => {
    useFlowStore.setState({
      nodes: [{
        id: 'rs-pod',
        type: 'Pod',
        parentId: '1',
        position: { x: 24, y: 30 },
        data: { isManuallyResized: true },
        width: 226,
        height: 92,
      }] as any,
    });

    render(<ReplicaSetNode {...defaultProps} />);
    expect(screen.getByTestId('node-resizer').getAttribute('data-min-width')).toBe('274');
  });

  it('keeps the one-column width floor when grid Pods are currently wrapped', () => {
    useFlowStore.setState({
      nodes: [
        {
          id: 'rs-pod-1',
          type: 'Pod',
          parentId: '1',
          position: { x: 24, y: 30 },
          data: { isManuallyResized: true },
          width: 226,
          height: 92,
        },
        {
          id: 'rs-pod-2',
          type: 'Pod',
          parentId: '1',
          position: { x: 270, y: 30 },
          data: { isManuallyResized: true },
          width: 226,
          height: 92,
        },
      ] as any,
    });

    const props = {
      ...defaultProps,
      data: { ...defaultProps.data, podLayoutMode: 'grid' },
    };
    render(<ReplicaSetNode {...props} />);

    expect(screen.getByTestId('node-resizer').getAttribute('data-min-width')).toBe('274');
  });

  it('renders the namespace-style type badge and rename title in the top-left overlay header', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const { container } = render(<ReplicaSetNode {...defaultProps} />);
    expect(screen.getByText('REPLICASET')).toBeInTheDocument();
    expect(screen.getByText('test-rs')).toBeInTheDocument();
    expect(screen.getByTitle('Double click to rename: test-rs')).toBeInTheDocument();
    const header = screen.getByText('REPLICASET').parentElement as HTMLElement;
    expect(header.className).toContain('absolute');
    expect(header.className).toContain('-top-3');
    expect(header.className).toContain('left-8');
    expect(container.querySelectorAll('.lucide-settings, .lucide-trash2')).toHaveLength(2);
  });

  it('shows replica count if greater than 1', () => {
    const props = {
      ...defaultProps,
      data: { ...defaultProps.data, replicas: 3 },
    };
    render(<ReplicaSetNode {...props} />);
    expect(screen.getByText('x3')).toBeInTheDocument();
  });

  it('does not show replica count if equal to 1', () => {
    render(<ReplicaSetNode {...defaultProps} />);
    expect(screen.queryByText('x1')).not.toBeInTheDocument();
  });

  it('applies light mode classes', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const { container } = render(<ReplicaSetNode {...defaultProps} />);
    expect(container.firstChild).toHaveClass('replicaset-node-container-light');
  });

  it('applies dark mode classes', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const { container } = render(<ReplicaSetNode {...defaultProps} />);
    expect(container.firstChild).toHaveClass('replicaset-node-container-dark');
  });

  it('applies selected classes', () => {
    useFlowStore.setState({ colorMode: 'dark' });
    const { container } = render(<ReplicaSetNode {...defaultProps} selected={true} />);
    expect(container.firstChild).toHaveClass('replicaset-node-selected-dark');
  });

  it('applies selected classes in light mode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const { container } = render(<ReplicaSetNode {...defaultProps} selected={true} />);
    expect(container.firstChild).toHaveClass('replicaset-node-selected-light');
  });

  it('applies quick connect target ring classes when quickConnectTargetNodeId matches id', () => {
    useFlowStore.setState({ quickConnectTargetNodeId: '1' });
    const { container } = render(<ReplicaSetNode {...defaultProps} />);
    expect(container.firstChild).toHaveClass('ring-4', 'ring-emerald-400/80', 'animate-pulse');
  });
});
