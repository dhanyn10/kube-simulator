import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BaseNode } from '@/features/nodes/BaseNode';
import { useFlowStore } from '@/store';
import { ReactFlowProvider } from '@xyflow/react';
import { Box } from 'lucide-react';

describe('BaseNode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark', draggingSidebarItem: null, nodes: [] });
  });

  const defaultProps = {
    id: '1',
    type: 'Pod',
    title: 'Test Node',
    icon: Box,
    color: 'blue',
    data: { label: 'Node Label', replicas: 1, type: 'Pod' } as any
  };

  it('renders correctly with basic data', () => {
    render(
      <ReactFlowProvider>
        <BaseNode {...defaultProps} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Test Node')).toBeInTheDocument();
    expect(screen.getByText('Node Label')).toBeInTheDocument();
  });

  it('handles renaming and sanitizes name', () => {
    const onRename = vi.fn();
    const props = {
      ...defaultProps,
      data: { ...defaultProps.data, onRename }
    };

    render(
      <ReactFlowProvider>
        <BaseNode {...props} />
      </ReactFlowProvider>
    );

    const label = screen.getByText('Node Label');
    fireEvent.doubleClick(label);

    const input = screen.getByDisplayValue('Node Label');
    fireEvent.change(input, { target: { value: 'New Name' } });
    fireEvent.blur(input);

    expect(onRename).toHaveBeenCalledWith('new-name');
  });

  it('shows replicas badge and stacked card only when replicas > 3, and hides them when replicas <= 3', () => {
    // When replicas <= 3 (e.g. 2 or 3), replica badge and stacked border must NOT be shown
    const propsLow = {
      ...defaultProps,
      data: { ...defaultProps.data, replicas: 2 }
    };
    const { rerender } = render(
      <ReactFlowProvider>
        <BaseNode {...propsLow} />
      </ReactFlowProvider>
    );
    expect(screen.queryByText('x2')).toBeNull();

    // When replicas > 3 (e.g. 5), badge and stacked border are rendered in dark and light modes
    const propsHigh = {
      ...defaultProps,
      data: { ...defaultProps.data, replicas: 5 }
    };
    rerender(
      <ReactFlowProvider>
        <BaseNode {...propsHigh} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('x5')).toBeInTheDocument();

    useFlowStore.setState({ colorMode: 'light' });
    rerender(
      <ReactFlowProvider>
        <BaseNode {...propsHigh} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('x5')).toBeInTheDocument();
  });

  it('applies role-drag-inside-ns or role-drag-outside-ns when dragging Role from sidebar', () => {
    useFlowStore.setState({
      draggingSidebarItem: 'Role',
      nodes: [
        { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, data: {} },
        { id: 'node-in-ns', type: 'Pod', parentId: 'ns1', position: { x: 10, y: 10 }, data: { label: 'In NS', isHovered: true } },
        { id: 'node-incompatible', type: 'Internet', position: { x: 100, y: 100 }, data: { label: 'Internet' } }
      ]
    });

    const { container: containerIn } = render(
      <ReactFlowProvider>
        <BaseNode {...defaultProps} id="node-in-ns" data={{ ...defaultProps.data, isHovered: true }} />
      </ReactFlowProvider>
    );
    expect((containerIn.firstChild as HTMLElement).className).toContain('role-drag-inside-ns');

    const { container: containerOut } = render(
      <ReactFlowProvider>
        <BaseNode {...defaultProps} id="node-incompatible" data={{ ...defaultProps.data, type: 'Internet' }} />
      </ReactFlowProvider>
    );
    expect((containerOut.firstChild as HTMLElement).className).toContain('role-drag-outside-ns');
  });

  it('applies drop-feedback-valid and drop-feedback-invalid classes', () => {
    const { container: validContainer } = render(
      <ReactFlowProvider>
        <BaseNode {...defaultProps} data={{ ...defaultProps.data, dropFeedback: 'valid' }} />
      </ReactFlowProvider>
    );
    expect((validContainer.firstChild as HTMLElement).className).toContain('drop-feedback-valid');

    const { container: invalidContainer } = render(
      <ReactFlowProvider>
        <BaseNode {...defaultProps} data={{ ...defaultProps.data, dropFeedback: 'invalid' }} />
      </ReactFlowProvider>
    );
    expect((invalidContainer.firstChild as HTMLElement).className).toContain('drop-feedback-invalid');
  });

  it('renders BaseNode with crashing status override and mega replicas (100) using 100 GitHub contribution boxes', () => {
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode
          id="mega-pod"
          type="Pod"
          title="Mega Pod"
          icon={Box}
          color="emerald"
          statusOverride="crashing"
          data={{
            label: 'mega-pod',
            type: 'Pod',
            replicas: 100,
            status: 'crashing',
            runtime: 'nodejs',
            webserver: 'nginx',
            image: 'custom/app:v1',
          }}
        />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Crashing')).toBeInTheDocument();
    expect(screen.getByText('x100')).toBeInTheDocument();

    // Verify 100 GitHub contribution boxes are rendered (aspect-square elements with Pod title)
    const contribBoxes = container.querySelectorAll('[title^="Pod "]');
    expect(contribBoxes).toHaveLength(100);
    expect(contribBoxes[0]).toHaveAttribute('title', 'Pod 1');
    expect(contribBoxes[99]).toHaveAttribute('title', 'Pod 100');
  });

  it('renders roles and configMaps attached section at bottom for items without ID', () => {
    render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          data={{
            ...defaultProps.data,
            roles: [{ name: 'my-role-noid' }],
            configMaps: [{ name: 'my-cm-noid' }],
            secrets: [{ name: 'my-sec-noid' }],
            hpas: [{ name: 'my-hpa-noid', minReplicas: 1, maxReplicas: 10, targetCPU: 50 }],
          }}
        />
      </ReactFlowProvider>
    );

    expect(screen.getByTitle('Role: my-role-noid')).toBeInTheDocument();
    expect(screen.getByTitle('ConfigMap: my-cm-noid')).toBeInTheDocument();
    expect(screen.getByTitle('Secret: my-sec-noid')).toBeInTheDocument();
    expect(screen.getByTitle('HPA: my-hpa-noid (Min: 1, Max: 10, CPU: 50%)')).toBeInTheDocument();
  });

  it('renders status indicators correctly for Internet and PVC node types', () => {
    const { container: c1 } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          data={{ label: 'Internet Node', type: 'Internet' }}
        />
      </ReactFlowProvider>
    );

    expect(c1.querySelector('.rounded-full.w-1\\.5')).toBeNull();

    const { container: c2 } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          data={{ label: 'PVC Node', type: 'PVC' }}
        />
      </ReactFlowProvider>
    );

    expect(c2.querySelector('.rounded-full.w-1\\.5')).toBeNull();
  });

  it('renders title fallback from data.type when title is empty and handles hideSettings prop', () => {
    render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          title=""
          hideSettings={true}
          data={{ label: 'No Title Pod', type: 'Pod' }}
        />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Pod')).toBeInTheDocument();
    expect(screen.queryByTitle('Configure Node')).toBeNull();
  });

  it('renders moving dashed border SVG and blue progress bars when hovered from autocomplete dropdown', () => {
    useFlowStore.setState({
      hoveredAutocompletePodName: 'hovered-pod-x8k2p'
    });

    const { container: c1 } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          data={{ label: 'hovered-pod-x8k2p', replicas: 1, type: 'Pod' }}
        />
      </ReactFlowProvider>
    );

    // Verify moving dashed border SVG is rendered
    const svgOverlay = c1.querySelector('svg.traffic-line');
    expect(svgOverlay).not.toBeNull();

    // Verify >3 replicas progress bars turn blue when autocomplete hovered
    const { container: c2 } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          data={{ label: 'hovered-pod-x8k2p', replicas: 5, parentReplicas: 5, type: 'Pod' }}
        />
      </ReactFlowProvider>
    );

    const blueSegment = c2.querySelector('.bg-blue-500');
    expect(blueSegment).not.toBeNull();
  });

  it('renders red replica progress bars when pod is pending or crashing, and emerald green when ready', () => {
    // Pending status -> red-500
    const { container: cPending } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          statusOverride="pending"
          data={{ label: 'stacked-pod-1', replicas: 5, parentReplicas: 5, status: 'pending', type: 'Pod' }}
        />
      </ReactFlowProvider>
    );
    expect(cPending.querySelector('.bg-red-500')).not.toBeNull();

    // Crashing status -> red-600
    const { container: cCrashing } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          statusOverride="crashing"
          data={{ label: 'stacked-pod-2', replicas: 5, parentReplicas: 5, status: 'crashing', type: 'Pod' }}
        />
      </ReactFlowProvider>
    );
    expect(cCrashing.querySelector('.bg-red-600')).not.toBeNull();

    // Ready status -> emerald-500
    const { container: cReady } = render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          statusOverride="ready"
          data={{ label: 'stacked-pod-3', replicas: 5, parentReplicas: 5, status: 'ready', type: 'Pod' }}
        />
      </ReactFlowProvider>
    );
    expect(cReady.querySelector('.bg-emerald-500')).not.toBeNull();
  });

  it('renders secrets, hpas, light mode, and nested namespace parent container styles', () => {
    useFlowStore.setState({
      colorMode: 'light',
      nodes: [
        { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, data: {} },
        { id: 'p1', type: 'Deployment', parentId: 'ns1', position: { x: 0, y: 0 }, data: {} },
        { id: 'child-pod', type: 'Pod', parentId: 'p1', position: { x: 0, y: 0 }, data: {} },
      ]
    });

    render(
      <ReactFlowProvider>
        <BaseNode
          {...defaultProps}
          id="child-pod"
          statusOverride="pending"
          data={{
            ...defaultProps.data,
            secrets: [{ id: 's1', name: 'my-sec' }],
            hpas: [{ id: 'h1', name: 'my-hpa', minReplicas: 1, maxReplicas: 5, targetCPU: 80 }],
          }}
        />
      </ReactFlowProvider>
    );

    expect(screen.getByTitle('Secret: my-sec')).toBeInTheDocument();
    expect(screen.getByTitle('HPA: my-hpa (Min: 1, Max: 5, CPU: 80%)')).toBeInTheDocument();
  });

  it('applies quick connect target ring and pulse classes when quickConnectTargetNodeId matches id and data.type is undefined', () => {
    useFlowStore.setState({ quickConnectTargetNodeId: 'qc-node-1' });

    const props = {
      ...defaultProps,
      id: 'qc-node-1',
      data: { ...defaultProps.data, type: undefined }
    };

    const { container } = render(
      <ReactFlowProvider>
        <BaseNode {...props} />
      </ReactFlowProvider>
    );

    const rootElement = container.firstChild as HTMLElement;
    expect(rootElement.className).toContain('ring-emerald-400/80');
    expect(rootElement.className).toContain('animate-pulse');
  });
});
