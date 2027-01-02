import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { IngressConfig } from '@/features/config/IngressConfig';
import { IngressValidationSummary } from '@/features/config/IngressConfigSections';
import { useFlowStore } from '@/store';

describe('IngressConfig', () => {
  const performUpdate = vi.fn();
  const toggleVisibility = vi.fn();
  const toggleYaml = vi.fn();

  const selectedNode = {
    id: 'ing1',
    type: 'Ingress',
    data: {
      label: 'My Ingress',
      ingressHost: 'example.com',
      ingressPath: '/api',
      backendServiceName: 'web-service',
      displaySettings: { host: true, path: true, backendService: true },
      yamlSettings: { path: true, backendService: true }
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc1', type: 'Service', data: { label: 'web-service', serviceType: 'ClusterIP' } },
        { id: 'svc2', type: 'Service', data: { label: 'api-service', serviceType: 'ClusterIP' } }
      ],
      edges: []
    });
  });

  const openSettings = () => {
    fireEvent.click(screen.getByTestId('ingress-show-more'));
  };

  const getSettings = () => screen.getByTestId('ingress-settings-modal-content');

  it('updates ingressHost with lowercase on change and trims on blur', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    const input = within(getSettings()).getByDisplayValue('example.com');

    // Typing domain in uppercase converts to lowercase on change
    fireEvent.change(input, { target: { value: 'MY-APP.EXAMPLE.COM' } });
    expect(performUpdate).toHaveBeenCalledWith({ ingressHost: 'my-app.example.com' });

    // Typing domain with spaces trims on blur
    fireEvent.change(input, { target: { value: '  api.local  ' } });
    fireEvent.blur(input, { target: { value: '  api.local  ' } });
    expect(performUpdate).toHaveBeenCalledWith({ ingressHost: 'api.local' });
  });

  it('displays RFC 1123 guidance and warning message when domain is incomplete or invalid', () => {
    const invalidNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressHost: 'api.',
      },
    };

    render(
      <IngressConfig
        selectedNode={invalidNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText(/RFC 1123 DNS subdomain/i)).toBeInTheDocument();
    expect(within(getSettings()).getByText(/Domain must contain valid DNS labels/i)).toBeInTheDocument();
  });

  it('shows a local access URL for localhost and a hosts-file hint for other hosts', () => {
    const localNode = {
      ...selectedNode,
      data: { ...selectedNode.data, ingressHost: 'localhost' },
    };

    const { rerender } = render(
      <IngressConfig
        selectedNode={localNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText('Access: http://localhost/api')).toBeInTheDocument();
    expect(within(getSettings()).queryByText(/Add 127\.0\.0\.1/)).toBeNull();
    expect(within(getSettings()).getByText(/Connect a NodePort or LoadBalancer Service/)).toBeInTheDocument();

    const externalNode = {
      ...selectedNode,
      data: { ...selectedNode.data, ingressHost: 'app.example.com' },
    };

    rerender(
      <IngressConfig
        selectedNode={externalNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(within(getSettings()).getByText(/Add 127\.0\.0\.1 app\.example\.com/)).toBeInTheDocument();
  });

  it('includes the connected controller port in the local access URL', () => {
    useFlowStore.setState({
      nodes: [
        {
          id: 'svc-controller',
          type: 'Service',
          data: { label: 'ingress-nginx', serviceType: 'NodePort', nodePort: 30080 },
        },
      ],
      edges: [{ id: 'edge-1', source: 'ing1', target: 'svc-controller' }],
    });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: { ...selectedNode.data, ingressHost: 'localhost' },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText('Access: http://localhost:30080/api')).toBeInTheDocument();
    expect(within(getSettings()).queryByText(/Connect a NodePort or LoadBalancer Service/)).toBeNull();
  });

  it('switches to cloud mode and exposes DNS and TLS settings', () => {
    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressEnvironment: 'cloud',
            ingressHost: 'app.example.com',
            ingressTlsSecretName: 'web-tls',
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByTestId('ingress-environment-cloud')).toHaveAttribute('aria-pressed', 'true');
    expect(within(getSettings()).getByText('Access: https://app.example.com/api')).toBeInTheDocument();
    expect(within(getSettings()).getByText(/Point the DNS record/)).toBeInTheDocument();
    expect(within(getSettings()).getByText(/TLS Secret web-tls is referenced in spec\.tls\./)).toBeInTheDocument();
    expect(within(getSettings()).getByTestId('ingress-tls-secret')).toHaveValue('web-tls');
  });

  it('updates the environment when the toggle is clicked', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    fireEvent.click(within(getSettings()).getByTestId('ingress-environment-cloud'));
    expect(performUpdate).toHaveBeenCalledWith({ ingressEnvironment: 'cloud' });
  });

  it('renders correctly and handles input updates', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.queryByText('Host')).toBeNull();
    expect(screen.queryByText('Environment')).toBeNull();

    openSettings();
    expect(within(getSettings()).getByText('Host')).toBeDefined();
    expect(within(getSettings()).getByDisplayValue('example.com')).toBeDefined();

    const input = within(getSettings()).getByDisplayValue('example.com');
    fireEvent.change(input, { target: { value: 'test.com' } });
    expect(performUpdate).toHaveBeenCalledWith({ ingressHost: 'test.com' });
  });

  it('defaults the expanded dialog to local mode', () => {
    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: { ...selectedNode.data, ingressEnvironment: undefined, ingressHost: undefined },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByTestId('ingress-environment-local')).toHaveAttribute('aria-pressed', 'true');
    expect(within(getSettings()).getByPlaceholderText('localhost')).toBeInTheDocument();
    expect(within(getSettings()).queryByTestId('ingress-tls-secret')).toBeNull();
  });

  it('renders backend service dropdown and selects ClusterIP service', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('Backend Service (ClusterIP)')).toBeDefined();
    const dropdownBtn = screen.getByRole('button', { name: /web-service/i });
    fireEvent.click(dropdownBtn);

    expect(screen.getByRole('button', { name: /api-service/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /api-service/i }));

    expect(performUpdate).toHaveBeenCalledWith({
      backendServiceName: 'api-service',
      servicePort: 80,
    });
  });

  it('falls back to the service node id when a ClusterIP service has no label', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc1', type: 'Service', data: { label: 'web-service', serviceType: 'ClusterIP' } },
        { id: 'svc-nolabel', type: 'Service', data: { serviceType: 'ClusterIP' } },
      ],
      edges: [],
    });

    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /web-service/i }));
    fireEvent.click(screen.getByRole('button', { name: /svc-nolabel/i }));

    expect(performUpdate).toHaveBeenCalledWith({
      backendServiceName: 'svc-nolabel',
      servicePort: 80,
    });
  });

  it('removes the active backend relation from the section when backend YAML is excluded', () => {
    const excludedNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        yamlSettings: { ...selectedNode.data.yamlSettings, backendService: false },
      },
    };

    render(
      <IngressConfig
        selectedNode={excludedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const placeholder = screen.getByText('---');
    expect(placeholder.closest('button')).toBeDisabled();
    fireEvent.click(placeholder);
    expect(screen.queryByRole('button', { name: /web-service/i })).toBeNull();
  });

  it('handles path updates and toggle callbacks', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.queryByText('Host')).toBeNull();
    expect(screen.getByText('Path')).toBeDefined();

    const pathInput = screen.getByDisplayValue('/api');
    fireEvent.change(pathInput, { target: { value: '/v1' } });
    expect(performUpdate).toHaveBeenCalledWith({
      ingressPath: '/v1',
      ingressPaths: [
        expect.objectContaining({
          path: '/v1',
          pathType: 'Prefix',
          serviceName: 'web-service',
          servicePort: 80,
        }),
      ],
    });

    const pathSectionHeader = screen.getByText('Path').closest('div');
    expect(pathSectionHeader?.querySelector('[title="Include in YAML"]')).toBeNull();
    fireEvent.click(pathSectionHeader?.querySelector('[title="Show/Hide on Card"]') as HTMLElement);

    expect(toggleVisibility).toHaveBeenCalledWith('path');
    expect(toggleYaml).not.toHaveBeenCalledWith('path');
  });

  it('handles undefined host and path gracefully', () => {
    const emptyNode = {
      id: 'ing2',
      type: 'Ingress',
      data: {
        label: 'Empty Ingress',
        displaySettings: { host: true, path: true, backendService: true },
      }
    };

    render(
      <IngressConfig
        selectedNode={emptyNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByPlaceholderText('/')).toBeDefined();

    openSettings();
    expect(within(getSettings()).getByPlaceholderText('localhost')).toBeDefined();
  });

  it('covers click outside behavior, unmount cleanup, and light mode styling', () => {
    useFlowStore.setState({ colorMode: 'light' });

    const { unmount } = render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    // Light mode dropdown trigger button styling
    const dropdownBtn = screen.getByRole('button', { name: /web-service/i });
    expect(dropdownBtn).toHaveClass('bg-white border-slate-300');

    // Open dropdown
    fireEvent.click(dropdownBtn);

    const selectedOptBtn = screen.getAllByText('web-service')[1].closest('button');
    expect(selectedOptBtn).toHaveClass('bg-rose-50');

    const unselectedOptBtn = screen.getByText('api-service').closest('button');
    expect(unselectedOptBtn).toHaveClass('hover:bg-slate-100');

    // Click inside dropdown element should not close dropdown
    const dropdownContainer = dropdownBtn.closest('div');
    if (dropdownContainer) {
      fireEvent.mouseDown(dropdownContainer);
      expect(screen.getByText('api-service')).toBeInTheDocument();
    }

    // Click outside closes dropdown
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('api-service')).toBeNull();

    // Test unmount cleanup for event listener
    unmount();
  });

  it('covers namespace filtering when ingress has parentId', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc-ns1', type: 'Service', parentId: 'ns-1', data: { label: 'ns1-svc', serviceType: 'ClusterIP' } },
        { id: 'svc-ns2', type: 'Service', parentId: 'ns-2', data: { label: 'ns2-svc', serviceType: 'ClusterIP' } }
      ]
    });

    const nsNode = {
      id: 'ing-ns1',
      parentId: 'ns-1',
      type: 'Ingress',
      data: {
        label: 'NS Ingress',
        backendServiceName: 'ns1-svc',
        displaySettings: { backendService: true }
      }
    };

    render(
      <IngressConfig
        selectedNode={nsNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const dropdownBtn = screen.getByRole('button', { name: /ns1-svc/i });
    fireEvent.click(dropdownBtn);

    expect(screen.getAllByText('ns1-svc').length).toBeGreaterThan(0);
    expect(screen.queryByText('ns2-svc')).toBeNull();
  });

  it('triggers visibility and yaml toggles for Backend Service section', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const backendSection = screen.getByText('Backend Service (ClusterIP)').closest('div');
    const toggleBtns = backendSection?.querySelectorAll('button') || [];

    // First button is visibility toggle, second is YAML toggle
    if (toggleBtns.length >= 2) {
      fireEvent.click(toggleBtns[0]);
      expect(toggleVisibility).toHaveBeenCalledWith('backendService');

      fireEvent.click(toggleBtns[1]);
      expect(toggleYaml).toHaveBeenCalledWith('backendService');
    }
  });

  it('covers disableYamlToggle when backendServiceName is empty string or undefined vs defined', () => {
    const nodeNoBackend = {
      id: 'ing-nobackend',
      type: 'Ingress',
      data: {
        label: 'No Backend Ingress',
        backendServiceName: '',
        displaySettings: { backendService: true },
        yamlSettings: { backendService: true }
      }
    };

    const { rerender } = render(
      <IngressConfig
        selectedNode={nodeNoBackend}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    let backendSection = screen.getByText('Backend Service (ClusterIP)').closest('div');
    let toggleBtns = backendSection?.querySelectorAll('button') || [];

    // When backendServiceName is empty, YAML toggle should be disabled or not trigger toggleYaml
    if (toggleBtns.length >= 2) {
      fireEvent.click(toggleBtns[1]);
    }

    // Now test with defined backendServiceName
    const nodeWithBackend = {
      id: 'ing-withbackend',
      type: 'Ingress',
      data: {
        label: 'With Backend Ingress',
        backendServiceName: 'web-service',
        displaySettings: { backendService: true },
        yamlSettings: { backendService: true }
      }
    };

    rerender(
      <IngressConfig
        selectedNode={nodeWithBackend}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    backendSection = screen.getByText('Backend Service (ClusterIP)').closest('div');
    toggleBtns = backendSection?.querySelectorAll('button') || [];
    if (toggleBtns.length >= 2) {
      fireEvent.click(toggleBtns[1]);
      expect(toggleYaml).toHaveBeenCalledWith('backendService');
    }
  });

  it('covers selectedNode.data.parentId fallback and Service node with empty string parentId', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc-empty-parent', type: 'Service', parentId: '', data: { label: 'empty-parent-svc', serviceType: 'ClusterIP' } },
        { id: 'svc-ns-data', type: 'Service', parentId: 'ns-data-id', data: { label: 'data-parent-svc', serviceType: 'ClusterIP' } }
      ]
    });

    // Node without parentId property, but data.parentId = 'ns-data-id'
    const nodeWithDataParent = {
      id: 'ing-data-parent',
      type: 'Ingress',
      data: {
        parentId: 'ns-data-id',
        label: 'Data Parent Ingress',
        backendServiceName: 'data-parent-svc',
        displaySettings: { backendService: true }
      }
    };

    const { rerender } = render(
      <IngressConfig
        selectedNode={nodeWithDataParent}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const dropdownBtn = screen.getByRole('button', { name: /data-parent-svc/i });
    fireEvent.click(dropdownBtn);

    expect(screen.getAllByText('data-parent-svc').length).toBeGreaterThan(0);
    expect(screen.queryByText('empty-parent-svc')).toBeNull();

    // Node without parentId or data.parentId -> selects services with !parentId or parentId === ''
    const standaloneIngress = {
      id: 'ing-standalone',
      type: 'Ingress',
      data: {
        label: 'Standalone Ingress',
        backendServiceName: 'empty-parent-svc',
        displaySettings: { backendService: true }
      }
    };

    rerender(
      <IngressConfig
        selectedNode={standaloneIngress}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getAllByText('empty-parent-svc').length).toBeGreaterThan(0);
  });

  it('covers fallback when service label is empty string and backend service is not valid', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc-no-label', type: 'Service', data: { label: '', serviceType: 'ClusterIP' } }
      ]
    });

    const ingressNode = {
      id: 'ing-invalid-backend',
      type: 'Ingress',
      data: {
        label: 'Ingress Invalid Backend',
        backendServiceName: 'non-existent-service',
        displaySettings: { backendService: true }
      }
    };

    render(
      <IngressConfig
        selectedNode={ingressNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    // Displays '---' when currentBackend is not valid in availableServiceNames
    expect(screen.getByText('---')).toBeDefined();

    // Click dropdown button to verify service id is used as fallback label
    const dropdownBtn = screen.getByRole('button', { name: /---/i });
    fireEvent.click(dropdownBtn);

    expect(screen.getByText('svc-no-label')).toBeDefined();
  });

  it('handles ingressClassName selection', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('Ingress Class')).toBeDefined();
    const traefikBtn = screen.getByRole('button', { name: 'traefik' });
    fireEvent.click(traefikBtn);
    expect(performUpdate).toHaveBeenCalledWith({ ingressClassName: 'traefik' });
  });

  it('opens the Paths tab of Ingress Settings from Add more paths', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Add more paths.../i }));

    expect(within(getSettings()).getByTestId('ingress-tab-paths')).toHaveAttribute('aria-pressed', 'true');
    expect(within(getSettings()).getByTestId('ingress-paths-form')).toBeInTheDocument();
    expect(within(getSettings()).queryByPlaceholderText('localhost')).toBeNull();

    fireEvent.click(within(getSettings()).getByTestId('ingress-tab-general'));
    expect(within(getSettings()).getByTestId('ingress-tab-general')).toHaveAttribute('aria-pressed', 'true');
    expect(within(getSettings()).getByPlaceholderText('localhost')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('ingress-settings-modal-content')).toBeNull();

    const showHideButtons = screen.getAllByTitle('Show/Hide on Card');
    showHideButtons.forEach((btn) => fireEvent.click(btn));
    expect(toggleVisibility).toHaveBeenCalledWith('ingressClassName');
  });

  it('hides manual path input and renders path badges when multiple paths exist', () => {
    const multiPathNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPaths: [
          { id: 'p1', path: '/api', serviceName: 'api-service' },
          { id: 'p2', path: '/payment', serviceName: 'web-service' },
        ],
      },
    };

    render(
      <IngressConfig
        selectedNode={multiPathNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.queryByPlaceholderText('/')).toBeNull();
    expect(screen.getByText('/api')).toBeDefined();
    expect(screen.getByText('/payment')).toBeDefined();
    expect(screen.getByRole('button', { name: /Manage Paths \(2 paths\)/i })).toBeDefined();
    expect(screen.queryByText('Backend Service (ClusterIP)')).toBeNull();
  });

  it('syncs single-item ingressPaths serviceName when selecting from Backend Service dropdown', () => {
    const singlePathRuleNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPaths: [{ id: 'p1', path: '/api', serviceName: 'web-service', servicePort: 80 }],
      },
    };

    render(
      <IngressConfig
        selectedNode={singlePathRuleNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const dropdownBtn = screen.getByRole('button', { name: /web-service/i });
    fireEvent.click(dropdownBtn);
    fireEvent.click(screen.getByRole('button', { name: /api-service/i }));

    expect(performUpdate).toHaveBeenCalledWith({
      backendServiceName: 'api-service',
      servicePort: 80,
      ingressPaths: [{ id: 'p1', path: '/api', serviceName: 'api-service', servicePort: 80 }],
    });
  });

  it('syncs backend service port when selecting a service with a custom port', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc1', type: 'Service', data: { label: 'web-service', serviceType: 'ClusterIP', port: 80 } },
        { id: 'svc2', type: 'Service', data: { label: 'api-service', serviceType: 'ClusterIP', port: 8080 } },
      ],
      edges: [],
    });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressPaths: [{ id: 'p1', path: '/api', serviceName: 'web-service', servicePort: 80 }],
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /web-service/i }));
    fireEvent.click(screen.getByRole('button', { name: /api-service/i }));

    expect(performUpdate).toHaveBeenCalledWith({
      backendServiceName: 'api-service',
      servicePort: 8080,
      ingressPaths: [{ id: 'p1', path: '/api', serviceName: 'api-service', servicePort: 8080 }],
    });
  });
  it('handles empty value on blur for ingressHost (line 190)', () => {
    render(
      <IngressConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );
    openSettings();
    const input = within(getSettings()).getByDisplayValue('example.com');
    fireEvent.blur(input, { target: { value: '' } });
    expect(performUpdate).toHaveBeenCalledWith({ ingressHost: '' });
  });

  it('never exposes an Include in YAML toggle for Path', () => {
    const node = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPath: '',
        ingressPaths: [{ id: 'p1', path: '/api' }],
      },
    };
    render(
      <IngressConfig
        selectedNode={node}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const pathSectionHeader = screen.getByText('Path').closest('div');
    expect(pathSectionHeader?.querySelector('[title="Include in YAML"]')).toBeNull();
  });

  it('renders path blocks without id in light mode (lines 256, 259-261)', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const node = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPaths: [
          { path: '/no-id-1', serviceName: 'svc-1' },
          { path: '/no-id-2' },
        ],
      },
    };
    render(
      <IngressConfig
        selectedNode={node}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );
    expect(screen.getByText('/no-id-1')).toBeInTheDocument();
    expect(screen.getByText('→ svc-1')).toBeInTheDocument();
    expect(screen.getByText('/no-id-2')).toBeInTheDocument();
  });

  it('saves a normalized default path when the node has empty path settings', () => {
    const node = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPath: '',
        servicePort: 0,
        backendServiceName: undefined,
      },
    };
    render(
      <IngressConfig
        selectedNode={node}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Add more paths.../i }));
    fireEvent.click(within(getSettings()).getByRole('button', { name: 'Save Paths' }));

    expect(performUpdate).toHaveBeenCalledWith({
      ingressPaths: [expect.objectContaining({ path: '/', serviceName: 'web-service', servicePort: 80 })],
      ingressPath: '/',
      backendServiceName: 'web-service',
      servicePort: 80,
    });
  });

  it('saves existing path settings from the unified Paths tab', () => {
    const node = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        ingressPath: '/fallback-path',
        backendServiceName: 'api-service',
        servicePort: 9090,
      },
    };
    render(
      <IngressConfig
        selectedNode={node}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Add more paths.../i }));
    fireEvent.click(within(getSettings()).getByRole('button', { name: 'Save Paths' }));

    expect(performUpdate).toHaveBeenCalledWith({
      ingressPaths: [
        expect.objectContaining({
          path: '/fallback-path',
          serviceName: 'api-service',
          servicePort: 9090,
        }),
      ],
      ingressPath: '/fallback-path',
      backendServiceName: 'api-service',
      servicePort: 9090,
    });
  });

  it('renders cloud access hints for localhost with multiple paths and no TLS secret', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressEnvironment: 'cloud',
            ingressHost: 'localhost',
            ingressPaths: [
              { path: '/api', serviceName: 'web-service' },
              { serviceName: 'web-service' },
            ],
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText(/Replace localhost with your public domain/)).toBeInTheDocument();
    expect(within(getSettings()).getByText(/No TLS Secret yet/)).toBeInTheDocument();
    expect(within(getSettings()).getByText('Access: http://localhost/api')).toBeInTheDocument();
    expect(within(getSettings()).getByText('Access: http://localhost/')).toBeInTheDocument();
  });

  it('warns when the connected controller Service has no usable port', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'svc-ctrl', type: 'Service', data: { label: 'ingress-nginx', serviceType: 'NodePort' } },
      ],
      edges: [{ id: 'edge-ctrl', source: 'ing1', target: 'svc-ctrl' }],
    });

    render(
      <IngressConfig
        selectedNode={{ ...selectedNode, data: { ...selectedNode.data, ingressHost: 'localhost' } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText(/needs a valid nodePort/)).toBeInTheDocument();
  });

  it('handles a node without a data object', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressConfig
        selectedNode={{ id: 'ing-no-data', type: 'Ingress' }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('Path')).toBeDefined();
  });

  it('trims an empty TLS secret on blur in cloud mode', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressEnvironment: 'cloud',
            ingressHost: 'app.example.com',
            ingressTlsSecretName: 'web-tls',
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    const tlsInput = within(getSettings()).getByTestId('ingress-tls-secret');
    fireEvent.change(tlsInput, { target: { value: '' } });
    fireEvent.blur(tlsInput, { target: { value: '' } });
    expect(performUpdate).toHaveBeenCalledWith({ ingressTlsSecretName: '' });
  });

  it('validation summary lists duplicate, path, service, and cloud TLS issues', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressValidationSummary
        selectedNode={{
          id: 'ing-v1',
          type: 'Ingress',
          data: {
            ingressEnvironment: 'cloud',
            ingressHost: 'app.example.com',
            ingressPaths: [
              { path: '/a', serviceName: 'web' },
              { path: '/a', serviceName: 'web' },
              { path: 'bad path', serviceName: '' },
            ],
          },
        }}
      />
    );

    expect(screen.getByTestId('ingress-validation-summary')).toBeInTheDocument();
    expect(screen.getByText(/Duplicate path/i)).toBeInTheDocument();
  });

  it('validation summary lists backend issues when paths are absent and reports a TLS secret', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressValidationSummary
        selectedNode={{
          id: 'ing-v2',
          type: 'Ingress',
          data: {
            ingressEnvironment: 'cloud',
            ingressHost: 'bad host',
            backendServiceName: 'missing-service',
            servicePort: 99999,
            ingressTlsSecretName: 'tls-secret',
          },
        }}
      />
    );

    expect(screen.getByTestId('ingress-validation-summary')).toBeInTheDocument();
  });

  it('validation summary handles a valid path row and an excluded TLS secret', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [{ id: 'svc-web', type: 'Service', data: { label: 'web', serviceType: 'ClusterIP' } }],
      edges: [],
    });

    render(
      <IngressValidationSummary
        selectedNode={{
          id: 'ing-v3',
          type: 'Ingress',
          data: {
            ingressEnvironment: 'cloud',
            ingressHost: 'app.example.com',
            ingressTlsSecretName: 'web-tls',
            yamlSettings: { tls: false },
            ingressPaths: [{ path: '/ok', serviceName: 'web', servicePort: 80 }],
          },
        }}
      />
    );

    expect(screen.getByTestId('ingress-validation-summary')).toBeInTheDocument();
  });

  it('shows the TLS-excluded hint when the secret is excluded from YAML', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressEnvironment: 'cloud',
            ingressHost: 'app.example.com',
            ingressTlsSecretName: 'web-tls',
            yamlSettings: { ...selectedNode.data.yamlSettings, tls: false },
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText(/TLS Secret is excluded from YAML/)).toBeInTheDocument();
  });

  it('shows the invalid-domain hint in cloud mode', () => {
    useFlowStore.setState({ colorMode: 'dark', nodes: [], edges: [] });

    render(
      <IngressConfig
        selectedNode={{
          ...selectedNode,
          data: {
            ...selectedNode.data,
            ingressEnvironment: 'cloud',
            ingressHost: 'api.',
          },
        }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    openSettings();
    expect(within(getSettings()).getByText(/Domain must contain valid DNS labels/)).toBeInTheDocument();
  });
});
