import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ServiceNode } from '@/features/nodes/Service';
import { useFlowStore } from '@/store';
import { ReactFlowProvider } from '@xyflow/react';

// Mock BaseNode
vi.mock('@/features/nodes/BaseNode', () => ({
  BaseNode: ({ children, title }: any) => (
    <div data-testid="base-node">
      <span>{title}</span>
      {children}
    </div>
  )
}));

describe('ServiceNode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'dep1', type: 'Deployment', data: { label: 'my-app' } }
      ] as any,
      edges: [],
    });
  });

  it('renders correctly with default data in dark mode when selector is invalid', () => {
    const props = {
      id: 's1',
      type: 'Service',
      data: { label: 'My Service' }
    } as any;

    render(
      <ReactFlowProvider>
        <ServiceNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Service')).toBeDefined();
    expect(screen.getByText('type:')).toHaveClass('text-slate-500');
    expect(screen.getByText('ClusterIP')).toBeDefined();
    expect(screen.getByText('port:')).toHaveClass('text-slate-500');
    expect(screen.getByText('targetPort:')).toHaveClass('text-slate-500');
    expect(screen.getByText('Selector')).toBeDefined();
    const selectorEl = screen.getByText('app: ---');
    expect(selectorEl).toBeDefined();
    expect(selectorEl.style.color).toBe('');
  });

  it('renders correctly in light mode with light mode slate classes', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const props = {
      id: 's1',
      type: 'Service',
      data: { label: 'My Service' }
    } as any;

    render(
      <ReactFlowProvider>
        <ServiceNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('type:')).toHaveClass('text-slate-400');
    expect(screen.getByText('port:')).toHaveClass('text-slate-400');
    expect(screen.getByText('targetPort:')).toHaveClass('text-slate-400');
  });

  it('renders custom ports, serviceType, nodePort, and valid selector', () => {
    const props = {
      id: 's1',
      type: 'Service',
      data: {
        label: 'My Service',
        serviceType: 'NodePort',
        port: 8080,
        targetPort: 9090,
        nodePort: 30080,
        selector: 'my-app'
      }
    } as any;

    render(
      <ReactFlowProvider>
        <ServiceNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('NodePort')).toBeDefined();
    expect(screen.getByText('8080')).toBeDefined();
    expect(screen.getByText('9090')).toBeDefined();
    expect(screen.getByText('nodePort:')).toBeDefined();
    expect(screen.getByText('30080')).toBeDefined();
    const validSelectorEl = screen.getByText('app: my-app');
    expect(validSelectorEl).toBeDefined();
    expect(validSelectorEl.style.color).toBe('var(--color-mat-amber)');
  });

  it('respects displaySettings', () => {
    const props = {
      id: 's1',
      type: 'Service',
      data: {
        label: 'My Service',
        serviceType: 'NodePort',
        nodePort: 30080,
        displaySettings: {
          serviceType: false,
          port: false,
          targetPort: false,
          nodePort: false,
          selector: false
        }
      }
    } as any;

    render(
      <ReactFlowProvider>
        <ServiceNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.queryByText('type:')).toBeNull();
    expect(screen.queryByText('port:')).toBeNull();
    expect(screen.queryByText('targetPort:')).toBeNull();
    expect(screen.queryByText('nodePort:')).toBeNull();
    expect(screen.queryByText('Selector')).toBeNull();
  });

  it('validates selector matching for LoadBalancer, Ingress, ReplicaSet, and standalone vs child Pods', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ing1', type: 'Ingress', data: { label: 'ingress-label' } },
        { id: 'ing2', type: 'Ingress', data: {} },
        { id: 'rs1', type: 'ReplicaSet', data: { baseName: 'rs-app' } },
        { id: 'pod-standalone', type: 'Pod', data: { baseName: 'standalone-pod' } },
        { id: 'pod-child', type: 'Pod', parentId: 'dep1', data: { label: 'child-pod' } }
      ] as any
    });

    // 1. Service Type LoadBalancer matching Ingress label
    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode id="s-lb" type="Service" data={{ serviceType: 'LoadBalancer', nodePort: 31000, selector: 'ingress-label' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ingress-label')).toBeDefined();
    expect(screen.getByText('nodePort:')).toBeDefined();

    // 2. Service Type LoadBalancer matching Ingress ID when label is empty
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-lb2" type="Service" data={{ serviceType: 'LoadBalancer', selector: 'ing2' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ing2')).toBeDefined();

    // 3. Service matching ReplicaSet baseName
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-rs" type="Service" data={{ selector: 'rs-app' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: rs-app')).toBeDefined();

    // 4. Service matching standalone Pod baseName
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-pod" type="Service" data={{ selector: 'standalone-pod' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: standalone-pod')).toBeDefined();

    // 5. Child Pod with a missing parent resolves to a different namespace, so it does not match
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-child" type="Service" data={{ selector: 'child-pod' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: ---')).toBeDefined();
  });

  it('does not match workloads that only share a node ID with the selector', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'dep-nolabel', type: 'Deployment', data: {} },
        { id: 'pod-dataparent', type: 'Pod', data: { parentId: 'dep-nolabel' } },
      ] as any
    });

    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode id="s-idmatch" type="Service" data={{ selector: 'dep-nolabel' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: ---')).toBeDefined();

    // Standalone pod with data.parentId set
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-dataparentpod" type="Service" data={{ selector: 'pod-dataparent' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: ---')).toBeDefined();
  });

  it('does not match a standalone Pod by node ID alone', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'pod-id-only', type: 'Pod', data: {} }
      ] as any
    });

    render(
      <ReactFlowProvider>
        <ServiceNode id="s-podid" type="Service" data={{ selector: 'pod-id-only' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('app: ---')).toBeDefined();
  });

  it('shows the sanitized effective selector derived from a deployment edge', () => {
    useFlowStore.setState({
      nodes: [{ id: 'dep-1', type: 'Deployment', data: { label: 'My App' } }] as any,
      edges: [{ id: 'e1', source: 's-edge', target: 'dep-1' }] as any,
    });

    render(
      <ReactFlowProvider>
        <ServiceNode id="s-edge" type="Service" data={{}} />
      </ReactFlowProvider>
    );

    const selectorEl = screen.getByText('app: my-app');
    expect(selectorEl).toBeDefined();
    expect(selectorEl.style.color).toBe('var(--color-mat-amber)');
  });

  it('covers LoadBalancer service type targeting Deployment when Ingress node is also present on canvas', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ing1', type: 'Ingress', data: { label: 'other-ingress' } },
        { id: 'dep1', type: 'Deployment', data: { label: 'target-dep' } },
      ] as any
    });

    render(
      <ReactFlowProvider>
        <ServiceNode id="s-lb-dep" type="Service" data={{ serviceType: 'LoadBalancer', selector: 'target-dep' }} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('app: target-dep')).toBeDefined();
  });

  it('covers explicit displaySettings.selector = true with invalid vs valid selector', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'dep1', type: 'Deployment', data: { label: 'valid-app' } }
      ] as any
    });

    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode
          id="s-explicit-sel"
          type="Service"
          data={{
            selector: 'invalid-app',
            displaySettings: { selector: true }
          }}
        />
      </ReactFlowProvider>
    );

    const invalidEl = screen.getByText('app: ---');
    expect(invalidEl.style.color).toBe('');

    rerender(
      <ReactFlowProvider>
        <ServiceNode
          id="s-explicit-sel"
          type="Service"
          data={{
            selector: 'valid-app',
            displaySettings: { selector: true }
          }}
        />
      </ReactFlowProvider>
    );

    const validEl = screen.getByText('app: valid-app');
    expect(validEl.style.color).toBe('var(--color-mat-amber)');
  });

  it('shows the effective service type matching the manifest', () => {
    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode id="s-bad-type" type="Service" data={{ serviceType: 'ExternalName' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ClusterIP')).toBeDefined();

    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-yaml-type-off" type="Service" data={{ serviceType: 'NodePort', yamlSettings: { serviceType: false } }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ClusterIP')).toBeDefined();

    useFlowStore.setState({
      nodes: [{ id: 'sts-1', type: 'StatefulSet', data: { label: 'db' } }] as any,
    });
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-headless-target" type="Service" data={{ serviceType: 'ClusterIP', selector: 'db' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('Headless')).toBeDefined();
  });

  it('hides nodePort when out of range or excluded from YAML', () => {
    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode id="s-bad-np" type="Service" data={{ serviceType: 'NodePort', nodePort: 9999 }} />
      </ReactFlowProvider>
    );
    expect(screen.queryByText('nodePort:')).toBeNull();

    rerender(
      <ReactFlowProvider>
        <ServiceNode
          id="s-excluded-np"
          type="Service"
          data={{ serviceType: 'NodePort', nodePort: 30080, yamlSettings: { nodePort: false } }}
        />
      </ReactFlowProvider>
    );
    expect(screen.queryByText('nodePort:')).toBeNull();
  });

  it('renders nodePort in light mode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    render(
      <ReactFlowProvider>
        <ServiceNode id="s-np-light" type="Service" data={{ serviceType: 'NodePort', nodePort: 30080 }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('nodePort:')).toHaveClass('text-slate-400');

    // LoadBalancer with multiple ingressTargets
    useFlowStore.setState({
      nodes: [
        { id: 'ing-1', type: 'Ingress', data: { label: 'ingress-one' } },
        { id: 'ing-2', type: 'Ingress', data: {} },
      ] as any,
    });
    render(
      <ReactFlowProvider>
        <ServiceNode
          id="s-multi-ing"
          type="Service"
          data={{
            serviceType: 'LoadBalancer',
            ingressTargets: ['ingress-one', 'ing-2', 'stale-ingress'],
          }}
        />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ingress-one, ing-2')).toBeDefined();

    // LoadBalancer whose ingressTargets are all stale falls back to single selector validation
    cleanup();
    render(
      <ReactFlowProvider>
        <ServiceNode
          id="s-stale-ing"
          type="Service"
          data={{
            serviceType: 'LoadBalancer',
            selector: 'ingress-one',
            ingressTargets: ['stale-a', 'stale-b'],
          }}
        />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ingress-one')).toBeDefined();

    cleanup();
    render(
      <ReactFlowProvider>
        <ServiceNode
          id="s-stale-ing-no-selector"
          type="Service"
          data={{ serviceType: 'LoadBalancer', ingressTargets: ['stale-a'] }}
        />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ---')).toBeDefined();
  });

  it('shows Routing Target for NodePort, edge-connected, and ingress-id selections', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ing-labelled', type: 'Ingress', data: { label: 'my-gateway' } },
      ] as any,
      edges: [],
    });

    const { rerender } = render(
      <ReactFlowProvider>
        <ServiceNode id="s-np-ingress" type="Service" data={{ serviceType: 'NodePort', selector: 'my-gateway' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('Routing Target')).toBeDefined();
    expect(screen.getByText('ingress: my-gateway')).toBeDefined();

    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-id-ingress" type="Service" data={{ serviceType: 'LoadBalancer', selector: 'ing-labelled' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('ingress: ing-labelled')).toBeDefined();

    useFlowStore.setState({
      edges: [{ id: 'e1', source: 's-edge-ingress', target: 'ing-labelled' }] as any,
    });
    rerender(
      <ReactFlowProvider>
        <ServiceNode id="s-edge-ingress" type="Service" data={{ serviceType: 'LoadBalancer' }} />
      </ReactFlowProvider>
    );
    expect(screen.getByText('Routing Target')).toBeDefined();
    expect(screen.getByText('ingress: my-gateway')).toBeDefined();
  });
});
