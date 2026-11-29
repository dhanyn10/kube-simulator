import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { IngressSettingsModal } from '@/components/Modals/IngressSettingsModal';
import { useFlowStore } from '@/store';
import { normalizeIngressPath } from '@/lib/utils';

describe('IngressSettingsModal', () => {
  const performUpdate = vi.fn();
  const onClose = vi.fn();
  const toggleVisibility = vi.fn();

  const mockNode = {
    id: 'ing1',
    type: 'Ingress',
    data: {
      label: 'My Ingress',
      ingressHost: 'api.example.com',
      ingressPath: '/api',
      backendServiceName: 'api-service',
      servicePort: 8080,
      displaySettings: { host: true, path: false },
    },
  };

  const renderModal = (initialTab: 'general' | 'paths' = 'general', selectedNode = mockNode) =>
    render(
      <IngressSettingsModal
        isOpen
        onClose={onClose}
        initialTab={initialTab}
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={vi.fn()}
      />
    );

  const content = () => screen.getByTestId('ingress-settings-modal-content');

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc1', type: 'Service', data: { label: 'api-service', serviceType: 'ClusterIP', port: 8080 } },
        { id: 'svc2', type: 'Service', data: { label: 'web-service', serviceType: 'ClusterIP', port: 3000 } },
      ],
      edges: [],
    });
  });

  it('normalizes ingress paths to include a single leading slash', () => {
    expect(normalizeIngressPath('')).toBe('/');
    expect(normalizeIngressPath('   ')).toBe('/');
    expect(normalizeIngressPath('api/v1')).toBe('/api/v1');
    expect(normalizeIngressPath('/api/v1')).toBe('/api/v1');
  });

  it('opens on the General tab with host and environment settings', () => {
    renderModal();

    expect(within(content()).getByTestId('ingress-tab-general')).toHaveAttribute('aria-pressed', 'true');
    expect(within(content()).getByDisplayValue('api.example.com')).toBeInTheDocument();
    expect(within(content()).getByTestId('ingress-environment-local')).toHaveAttribute('aria-pressed', 'true');
    expect(within(content()).queryByTestId('ingress-paths-form')).toBeNull();
  });

  it('exposes working Show/Hide toggles for Host and Backend Service', () => {
    renderModal();

    const hostSection = within(content()).getByText('Host').closest('div');
    const backendSection = within(content()).getByText('Backend Service (ClusterIP)').closest('div');

    fireEvent.click(hostSection!.querySelector('[title="Show/Hide on Card"]') as HTMLElement);
    fireEvent.click(backendSection!.querySelector('[title="Show/Hide on Card"]') as HTMLElement);

    expect(toggleVisibility).toHaveBeenCalledWith('host');
    expect(toggleVisibility).toHaveBeenCalledWith('backendService');
    expect(within(content()).getByDisplayValue('api.example.com')).toBeInTheDocument();
    expect(within(content()).getByRole('button', { name: /api-service/i })).toBeInTheDocument();
  });

  it('opens on the Paths tab with a row seeded from the primary path', () => {
    renderModal('paths');

    expect(within(content()).getByTestId('ingress-tab-paths')).toHaveAttribute('aria-pressed', 'true');
    expect(within(content()).getByTestId('ingress-paths-form')).toBeInTheDocument();
    expect(within(content()).getByDisplayValue('/api')).toBeInTheDocument();
    expect(within(content()).getByDisplayValue('8080')).toBeInTheDocument();
  });

  it('renders existing ingressPaths when provided', () => {
    renderModal('paths', {
      ...mockNode,
      data: {
        ...mockNode.data,
        ingressPaths: [
          { id: 'p1', path: '/v1', serviceName: 'api-service', servicePort: 8080 },
          { id: 'p2', path: '/v2', serviceName: 'web-service', servicePort: 3000 },
        ],
      },
    });

    expect(within(content()).getByDisplayValue('/v1')).toBeInTheDocument();
    expect(within(content()).getByDisplayValue('/v2')).toBeInTheDocument();
    expect(within(content()).getByDisplayValue('3000')).toBeInTheDocument();
  });

  it('adds, edits, toggles, reassigns, deletes, and saves path rules', () => {
    renderModal('paths');

    fireEvent.click(within(content()).getByRole('button', { name: /Add Path/i }));
    expect(within(content()).getByDisplayValue('/path-2')).toBeInTheDocument();

    const secondPath = within(content()).getByDisplayValue('/path-2');
    fireEvent.change(secondPath, { target: { value: 'payment' } });
    fireEvent.blur(secondPath);
    expect(within(content()).getByDisplayValue('/payment')).toBeInTheDocument();

    fireEvent.click(within(content()).getByRole('button', { name: /Path type Prefix for path 2/i }));
    expect(within(content()).getByRole('button', { name: /Path type Exact for path 2/i })).toBeInTheDocument();

    const selects = within(content()).getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'web-service' } });
    expect(within(content()).getByDisplayValue('3000')).toBeInTheDocument();

    const portInput = within(content()).getByDisplayValue('3000');
    fireEvent.change(portInput, { target: { value: '9000' } });
    expect(within(content()).getByDisplayValue('9000')).toBeInTheDocument();

    fireEvent.click(within(content()).getAllByRole('button', { name: /Delete path/i })[0]);
    expect(within(content()).queryByDisplayValue('/api')).toBeNull();

    fireEvent.click(within(content()).getByRole('button', { name: 'Save Paths' }));
    expect(performUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        ingressPaths: [
          expect.objectContaining({
            path: '/payment',
            pathType: 'Exact',
            serviceName: 'web-service',
            servicePort: 9000,
          }),
        ],
        ingressPath: '/payment',
        backendServiceName: 'web-service',
        servicePort: 9000,
      })
    );
  });

  it('warns about duplicate paths and disables saving', () => {
    renderModal('paths');

    fireEvent.click(within(content()).getByRole('button', { name: /Add Path/i }));
    fireEvent.change(within(content()).getByDisplayValue('/path-2'), { target: { value: '/api' } });

    expect(within(content()).getByText(/Duplicate path detected/i)).toBeInTheDocument();
    expect(within(content()).getByRole('button', { name: 'Save Paths' })).toBeDisabled();
  });

  it('switches between General and Paths without closing the dialog', () => {
    renderModal('paths');

    fireEvent.click(within(content()).getByTestId('ingress-tab-general'));
    expect(within(content()).getByDisplayValue('api.example.com')).toBeInTheDocument();

    fireEvent.click(within(content()).getByTestId('ingress-tab-paths'));
    expect(within(content()).getByDisplayValue('/api')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });
});
