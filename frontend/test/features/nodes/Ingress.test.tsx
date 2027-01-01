import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { IngressNode } from '@/features/nodes/Ingress';
import '@testing-library/jest-dom';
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

describe('IngressNode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark' });
  });

  it('renders correctly with default data and does not render Backend Service on canvas card', () => {
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: { label: 'My Ingress' }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Ingress')).toBeDefined();
    expect(screen.getByText(/host: localhost/)).toBeDefined();
    expect(screen.getByText('Path')).toBeDefined();
    expect(screen.getByText('/')).toBeDefined();
    expect(screen.queryByText('Backend Service')).toBeNull();
  });

  it('renders custom host and path', () => {
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: {
        label: 'My Ingress',
        ingressHost: 'api.example.com',
        ingressPath: '/api/v1',
        ingressClassName: 'traefik'
      }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/host: api.example.com/)).toBeDefined();
    expect(screen.getByText('/api/v1')).toBeDefined();
    expect(screen.getByText('traefik')).toBeDefined();
  });

  it('respects displaySettings', () => {
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: {
        label: 'My Ingress',
        backendServiceName: 'api-service',
        displaySettings: {
          host: false,
          ingressClassName: false,
          backendService: false,
          path: false
        }
      }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.queryByText(/host:/)).toBeNull();
    expect(screen.queryByText(/class:/)).toBeNull();
    expect(screen.queryByText(/backend:/)).toBeNull();
    expect(screen.queryByText('Path')).toBeNull();
  });

  it('renders the backend service on the card and hides it when displaySettings.backendService is false', () => {
    const data = {
      label: 'My Ingress',
      backendServiceName: 'api-service',
      displaySettings: { backendService: true }
    };
    const { rerender } = render(
      <ReactFlowProvider>
        <IngressNode {...({ id: 'i1', type: 'Ingress', data } as any)} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/backend:/)).toHaveTextContent('api-service');

    rerender(
      <ReactFlowProvider>
        <IngressNode
          {...({
            id: 'i1',
            type: 'Ingress',
            data: { ...data, displaySettings: { backendService: false } }
          } as any)}
        />
      </ReactFlowProvider>
    );

    expect(screen.queryByText(/backend:/)).toBeNull();
  });

  it('falls back to the first path service as the card backend', () => {
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: {
        label: 'My Ingress',
        ingressPaths: [{ id: 'p1', path: '/api', serviceName: 'path-service' }]
      }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/backend:/)).toHaveTextContent('path-service');
  });

  it('renders host text styling in light colorMode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: { label: 'My Ingress Light' }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    const hostEl = screen.getByText(/host: localhost/);
    expect(hostEl).toHaveClass('text-slate-500');
  });

  it('renders backend service text styling in light colorMode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const props = {
      id: 'i1',
      type: 'Ingress',
      data: { label: 'My Ingress Light', backendServiceName: 'api-service' }
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    const backendEl = screen.getByText(/backend:/);
    expect(backendEl).toHaveClass('text-slate-500');
  });

  it('renders multiple paths as block elements showing only path strings', () => {
    const props = {
      id: 'i-multi',
      type: 'Ingress',
      data: {
        label: 'Multi Path Ingress',
        displaySettings: { path: true },
        ingressPaths: [
          { id: 'p1', path: '/api', serviceName: 'api-svc' },
          { id: 'p2', path: '/payment', serviceName: 'pay-svc' },
        ],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Paths (2)')).toBeDefined();
    const apiPath = screen.getByText('/api');
    const paymentPath = screen.getByText('/payment');
    expect(apiPath).toHaveClass('block');
    expect(paymentPath).toHaveClass('block');
    expect(screen.queryByText('Backend Service')).toBeNull();
  });

  it('renders multiple paths falling back to path string as key when id is omitted', () => {
    const props = {
      id: 'i-multi-no-id',
      type: 'Ingress',
      data: {
        label: 'Multi Path Without ID',
        displaySettings: { path: true },
        ingressPaths: [
          { path: '/v1', serviceName: 'v1-svc' },
          { path: '/v2', serviceName: 'v2-svc' },
        ],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Paths (2)')).toBeDefined();
    expect(screen.getByText('/v1')).toBeDefined();
    expect(screen.getByText('/v2')).toBeDefined();
  });

  it('limits the path preview to 3 items and shows remaining count', () => {
    const props = {
      id: 'i-many',
      type: 'Ingress',
      data: {
        label: 'Many Paths',
        displaySettings: { path: true },
        ingressPaths: [
          { id: 'p1', path: '/one', serviceName: 'svc-1' },
          { id: 'p2', path: '/two', serviceName: 'svc-2' },
          { id: 'p3', path: '/three', serviceName: 'svc-3' },
          { id: 'p4', path: '/four', serviceName: 'svc-4' },
          { id: 'p5', path: '/five', serviceName: 'svc-5' },
        ],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Paths (5)')).toBeDefined();
    expect(screen.getByText('/one')).toBeDefined();
    expect(screen.getByText('/two')).toBeDefined();
    expect(screen.getByText('/three')).toBeDefined();
    expect(screen.queryByText('/four')).toBeNull();
    expect(screen.getByText('+ 2 more...')).toBeDefined();
  });

  it('renders duplicate paths with different backends as distinct entries', () => {
    const props = {
      id: 'i-dup',
      type: 'Ingress',
      data: {
        label: 'Dup Paths',
        displaySettings: { path: true },
        ingressPaths: [
          { path: '/same', serviceName: 'svc-a' },
          { path: '/same', serviceName: 'svc-b' },
        ],
      },
    } as any;

    const { container } = render(
      <ReactFlowProvider>
        <IngressNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getAllByText('/same')).toHaveLength(2);
    expect(container.querySelectorAll('.text-rose-500').length).toBeGreaterThanOrEqual(2);
  });
});
