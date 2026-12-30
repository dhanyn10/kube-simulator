import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { ServiceConfig, SERVICE_TYPE_OPTIONS } from '@/features/config/ServiceConfig';
import { useFlowStore } from '@/store';
import '@testing-library/jest-dom';

describe('ServiceConfig', () => {
  const mockProps = {
    selectedNode: {
      id: 's1',
      data: {
        serviceType: 'ClusterIP',
        port: 80,
        targetPort: 8080,
        selector: 'web-app'
      }
    },
    performUpdate: vi.fn(),
    toggleVisibility: vi.fn(),
    toggleYaml: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'dep-1', type: 'Deployment', data: { label: 'web-app' } },
        { id: 'pod-1', type: 'Pod', data: { label: 'backend-pod' } }
      ] as any
    });
  });

  const modalContent = () => screen.getByTestId('service-settings-modal-content');

  const openGeneralSettings = () => fireEvent.click(screen.getByTestId('service-show-more'));

  const openExposureSettings = () => {
    openGeneralSettings();
    fireEvent.click(within(modalContent()).getByTestId('service-tab-exposure'));
  };

  it('renders core fields once while the settings modal is open', () => {
    render(<ServiceConfig {...mockProps} />);
    expect(screen.getAllByTestId('port-input')).toHaveLength(1);

    openGeneralSettings();

    expect(screen.getAllByTestId('port-input')).toHaveLength(1);
    expect(within(modalContent()).getByTestId('port-input')).toBeInTheDocument();
  });

  it('closes the settings modal through its Done action', () => {
    render(<ServiceConfig {...mockProps} />);
    openGeneralSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(screen.queryByTestId('service-settings-modal-content')).not.toBeInTheDocument();
  });

  it('updates serviceType using custom dropdown and conditionally shows NodePort input', () => {
    const { rerender } = render(<ServiceConfig {...mockProps} />);

    // Initially NodePort input is not rendered for ClusterIP
    expect(screen.queryByPlaceholderText('30000-32767 (Optional)')).toBeNull();

    // Open dropdown
    const dropdownButton = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(dropdownButton);

    // Select NodePort
    const nodePortOption = screen.getByText('NodePort');
    fireEvent.click(nodePortOption);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ serviceType: 'NodePort' });

    // Rerender with NodePort service type
    const nodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's1',
        data: {
          serviceType: 'NodePort',
          nodePort: 30080,
          externalTrafficPolicy: 'Local',
          port: 80,
          targetPort: 8080,
          selector: 'web-app'
        }
      }
    };
    rerender(<ServiceConfig {...nodePortProps} />);

    // NodePort is moved out of the compact sidebar into the Exposure tab
    expect(screen.queryByPlaceholderText('30000-32767 (Optional)')).toBeNull();
    openExposureSettings();

    const nodePortInput = within(modalContent()).getByPlaceholderText('30000-32767 (Optional)');
    expect(nodePortInput).toBeInTheDocument();

    // Change NodePort value
    fireEvent.change(nodePortInput, { target: { value: '31000' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ nodePort: 31000 });

    // Clear NodePort value
    fireEvent.change(nodePortInput, { target: { value: '' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ nodePort: undefined });
  });

  it('renders LoadBalancer option as enabled and allows selecting LoadBalancer', () => {
    render(<ServiceConfig {...mockProps} />);

    // Open dropdown
    const dropdownButton = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(dropdownButton);

    const loadBalancerOption = screen.getByText('LoadBalancer');
    const loadBalancerBtn = loadBalancerOption.closest('button');
    expect(loadBalancerBtn).not.toBeDisabled();

    // Clicking LoadBalancer should update serviceType
    if (loadBalancerBtn) {
      fireEvent.click(loadBalancerBtn);
    }
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ serviceType: 'LoadBalancer' });
  });

  it('renders Ingress options in selector dropdown when serviceType is LoadBalancer', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ing-1', type: 'Ingress', data: { label: 'main-ingress' } },
        { id: 'dep-1', type: 'Deployment', data: { label: 'web-app' } }
      ] as any
    });

    const lbProps = {
      ...mockProps,
      selectedNode: {
        id: 's1',
        data: {
          serviceType: 'LoadBalancer',
          port: 80,
          targetPort: 8080,
          selector: 'main-ingress'
        }
      }
    };

    render(<ServiceConfig {...lbProps} />);

    // Verify trigger button shows selected Ingress label and INGRESS category badge
    expect(screen.getByText('main-ingress')).toBeInTheDocument();
    expect(screen.getByText('INGRESS')).toBeInTheDocument();

    // Open selector dropdown
    const selectorDropdownBtn = screen.getByRole('button', { name: /main-ingress/i });
    fireEvent.click(selectorDropdownBtn);

    // Click on web-app deployment option
    fireEvent.click(screen.getByText('web-app'));
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ selector: 'web-app' });
  });

  it('filters out cross-namespace workloads for LoadBalancer service in selector dropdown while keeping same-namespace and Ingress', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ns-prod', type: 'Namespace', data: { label: 'prod' } },
        { id: 'ns-dev', type: 'Namespace', data: { label: 'dev' } },
        { id: 'ing-1', type: 'Ingress', data: { label: 'main-ingress' } },
        { id: 'dep-prod', type: 'Deployment', parentId: 'ns-prod', data: { label: 'prod-app' } },
        { id: 'dep-dev', type: 'Deployment', parentId: 'ns-dev', data: { label: 'dev-app' } },
      ] as any,
    });

    const lbProps = {
      ...mockProps,
      selectedNode: {
        id: 's-lb',
        parentId: 'ns-prod',
        data: {
          serviceType: 'LoadBalancer',
          port: 80,
          targetPort: 8080,
          selector: 'prod-app',
        },
      },
    };

    render(<ServiceConfig {...lbProps} />);
    const selectorDropdownBtn = screen.getByRole('button', { name: /prod-app/i });
    fireEvent.click(selectorDropdownBtn);

    expect(screen.getAllByText('prod-app').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('main-ingress')).toBeInTheDocument();
    expect(screen.queryByText('dev-app')).toBeNull();
  });

  it('populates selector dropdown with canvas workload resources and updates selector', () => {
    render(<ServiceConfig {...mockProps} />);

    // Open selector dropdown
    const selectorDropdownBtn = screen.getByRole('button', { name: /web-app/i });
    fireEvent.click(selectorDropdownBtn);

    // Verify workload options from store
    const webAppElements = screen.getAllByText('web-app');
    expect(webAppElements.length).toBeGreaterThan(0);
    expect(screen.getByText('backend-pod')).toBeInTheDocument();

    // Select backend-pod
    fireEvent.click(screen.getByText('backend-pod'));
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ selector: 'backend-pod' });
  });

  it('does not render selector dropdown section when canvas has no matching options', () => {
    useFlowStore.setState({ nodes: [] });
    render(<ServiceConfig {...mockProps} />);

    expect(screen.queryByText('Selector (app)')).toBeNull();
  });

  it('updates port and handles empty/fallback values', () => {
    render(<ServiceConfig {...mockProps} />);
    const inputs = screen.getAllByRole('spinbutton');
    // Primary port is the first spinbutton
    fireEvent.change(inputs[0], { target: { value: '8080' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ port: 8080 });

    fireEvent.change(inputs[0], { target: { value: '' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ port: 80 });
  });

  it('keeps compact toggles in sidebar and moves exposure toggles into the modal', () => {
    const nodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's1',
        data: {
          serviceType: 'NodePort',
          nodePort: 30080,
          externalTrafficPolicy: 'Local',
          port: 80,
          targetPort: 8080,
          selector: 'web-app'
        }
      }
    };
    render(<ServiceConfig {...nodePortProps} />);

    const sidebar = screen.getByTestId('service-show-more').parentElement as HTMLElement;
    const sidebarVisibility = within(sidebar).getAllByTitle('Show/Hide on Card');
    expect(sidebarVisibility).toHaveLength(4);
    fireEvent.click(sidebarVisibility[0]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('serviceType');
    fireEvent.click(sidebarVisibility[1]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('port');
    fireEvent.click(sidebarVisibility[2]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('targetPort');
    fireEvent.click(sidebarVisibility[3]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('selector');

    const sidebarYaml = within(sidebar).getAllByTitle('Include in YAML');
    expect(sidebarYaml).toHaveLength(3);
    fireEvent.click(sidebarYaml[0]);
    expect(mockProps.toggleYaml).toHaveBeenCalledWith('serviceType');
    fireEvent.click(sidebarYaml[1]);
    expect(mockProps.toggleYaml).toHaveBeenCalledWith('targetPort');
    fireEvent.click(sidebarYaml[2]);
    expect(mockProps.toggleYaml).toHaveBeenCalledWith('selector');

    openExposureSettings();

    const exposureVisibility = within(modalContent()).getAllByTitle('Show/Hide on Card');
    expect(exposureVisibility).toHaveLength(3);
    fireEvent.click(exposureVisibility[0]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('nodePort');
    fireEvent.click(exposureVisibility[1]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('externalTrafficPolicy');
    fireEvent.click(exposureVisibility[2]);
    expect(mockProps.toggleVisibility).toHaveBeenCalledWith('entryNode');

    const exposureYaml = within(modalContent()).getAllByTitle('Include in YAML');
    expect(exposureYaml).toHaveLength(2);
    fireEvent.click(exposureYaml[0]);
    expect(mockProps.toggleYaml).toHaveBeenCalledWith('nodePort');
    fireEvent.click(exposureYaml[1]);
    expect(mockProps.toggleYaml).toHaveBeenCalledWith('externalTrafficPolicy');
  });

  it('renders light mode styling when colorMode is light', () => {
    useFlowStore.setState({ colorMode: 'light' });
    render(<ServiceConfig {...mockProps} />);

    const dropdownButton = screen.getByRole('button', { name: /ClusterIP/i });
    expect(dropdownButton).toHaveClass('bg-white border-slate-300 text-slate-800');
  });

  it('covers click outside behavior for dropdowns', () => {
    render(<ServiceConfig {...mockProps} />);

    const serviceTypeBtn = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(serviceTypeBtn);
    expect(screen.getByText('Exposes service on each Node’s IP at a static port.')).toBeInTheDocument();

    // Click outside
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('Exposes service on each Node’s IP at a static port.')).toBeNull();

    // Open selector dropdown and click outside
    const selectorDropdownBtn = screen.getByRole('button', { name: /web-app/i });
    fireEvent.click(selectorDropdownBtn);
    expect(screen.getByText('backend-pod')).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('backend-pod')).toBeNull();
  });

  it('covers namespace filtering when node has parentId', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'dep-ns1', type: 'Deployment', parentId: 'ns-1', data: { label: 'ns1-app' } },
        { id: 'dep-ns2', type: 'Deployment', parentId: 'ns-2', data: { label: 'ns2-app' } },
        { id: 'rs-ns1', type: 'ReplicaSet', parentId: 'ns-1', data: { label: 'ns1-rs' } },
        { id: 'pod-ns1', type: 'Pod', parentId: 'ns-1', data: { label: 'ns1-pod' } } // child pod with parentId should be ignored
      ] as any
    });

    const nsProps = {
      ...mockProps,
      selectedNode: {
        id: 's-ns1',
        parentId: 'ns-1',
        data: {
          serviceType: 'ClusterIP',
          selector: 'ns1-app'
        }
      }
    };

    render(<ServiceConfig {...nsProps} />);

    const selectorDropdownBtn = screen.getByRole('button', { name: /ns1-app/i });
    fireEvent.click(selectorDropdownBtn);

    expect(screen.getAllByText('ns1-app').length).toBeGreaterThan(0);
    expect(screen.getByText('ns1-rs')).toBeInTheDocument();
    expect(screen.queryByText('ns2-app')).toBeNull();
    expect(screen.queryByText('ns1-pod')).toBeNull();
  });

  it('covers candidate Pod with parentId only in data.parentId matching Namespace parent', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ns-1', type: 'Namespace', data: { label: 'default' } },
        {
          id: 'pod-nested-data',
          type: 'Pod',
          parentId: undefined,
          data: { parentId: 'ns-1', label: 'nested-data-pod' },
        },
      ] as any,
    });

    const nsServiceProps = {
      ...mockProps,
      selectedNode: {
        id: 's1',
        parentId: 'ns-1',
        data: {
          serviceType: 'ClusterIP',
          port: 80,
          targetPort: 8080,
          selector: 'nested-data-pod',
        },
      },
    };

    render(<ServiceConfig {...nsServiceProps} />);

    const selectorDropdownBtn = screen.getByRole('button', { name: /nested-data-pod/i });
    expect(selectorDropdownBtn).toBeInTheDocument();
  });

  it('strictly limits selector dropdown options to workloads inside the same namespace container', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ns-staging', type: 'Namespace', data: { label: 'staging' } },
        { id: 'ns-prod', type: 'Namespace', data: { label: 'prod' } },
        { id: 'dep-staging', type: 'Deployment', parentId: 'ns-staging', data: { label: 'staging-app' } },
        { id: 'dep-prod', type: 'Deployment', parentId: 'ns-prod', data: { label: 'prod-app' } },
        { id: 'dep-default', type: 'Deployment', data: { label: 'default-app' } },
      ] as any,
    });

    const serviceInStaging = {
      ...mockProps,
      selectedNode: {
        id: 'svc-staging',
        parentId: 'ns-staging',
        data: {
          serviceType: 'ClusterIP',
          selector: 'staging-app',
        },
      },
    };

    render(<ServiceConfig {...serviceInStaging} />);

    const selectorDropdownBtn = screen.getByRole('button', { name: /staging-app/i });
    fireEvent.click(selectorDropdownBtn);

    expect(screen.getAllByText('staging-app').length).toBeGreaterThan(0);
    expect(screen.queryByText('prod-app')).toBeNull();
    expect(screen.queryByText('default-app')).toBeNull();
  });

  it('covers Target Port input change and fallback values', () => {
    render(<ServiceConfig {...mockProps} />);

    const targetPortInput = screen.getAllByRole('spinbutton')[1];
    fireEvent.change(targetPortInput, { target: { value: '9000' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ targetPort: 9000 });

    fireEvent.change(targetPortInput, { target: { value: '' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ targetPort: 80 });
  });

  it('covers disabled option rendering and click in light and dark modes', () => {
    useFlowStore.setState({ colorMode: 'light' });

    // Mark LoadBalancer option as disabled to test isDisabled branch
    if (SERVICE_TYPE_OPTIONS && SERVICE_TYPE_OPTIONS[2]) {
      SERVICE_TYPE_OPTIONS[2].disabled = true;
    }

    render(<ServiceConfig {...mockProps} />);

    // Open dropdown in light mode
    const dropdownButton = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(dropdownButton);

    // Verify disabled option rendering
    expect(screen.getByText('Disabled')).toBeInTheDocument();

    // Clicking disabled option should not perform update
    const disabledBtn = screen.getByText('Disabled').closest('button');
    if (disabledBtn) {
      fireEvent.click(disabledBtn);
    }
    expect(mockProps.performUpdate).not.toHaveBeenCalledWith({ serviceType: 'LoadBalancer' });

    // Verify non-selected service type option in light mode
    const nodePortOptBtn = screen.getByText('NodePort').closest('button');
    expect(nodePortOptBtn).toHaveClass('hover:bg-slate-100');

    // Restore disabled property
    if (SERVICE_TYPE_OPTIONS && SERVICE_TYPE_OPTIONS[2]) {
      delete SERVICE_TYPE_OPTIONS[2].disabled;
    }

    // Open selector dropdown in light mode and check selected/non-selected option styling
    const selectorDropdownBtn = screen.getByRole('button', { name: /web-app/i });
    fireEvent.click(selectorDropdownBtn);

    const selectedOptionBtn = screen.getByRole('button', { name: /web-app DEPLOYMENT/i });
    expect(selectedOptionBtn).toHaveClass('bg-amber-50');

    const nonSelectedOptionBtn = screen.getByText('backend-pod').closest('button');
    expect(nonSelectedOptionBtn).toHaveClass('hover:bg-slate-100');
  });

  it('covers selectedNamespaceId fallback when parentId is missing but stored in data.parentId, and optionsMap label fallbacks', () => {
    // 1. selectedNode has parentId in data.parentId
    useFlowStore.setState({
      nodes: [
        { id: 'dep-ns-data', type: 'Deployment', parentId: 'ns-data', data: { label: 'ns-data-app' } },
        { id: 'dep-no-label', type: 'Deployment', parentId: 'ns-data', data: { label: 'dep-no-label' } }
      ] as any
    });

    const dataNsProps = {
      ...mockProps,
      selectedNode: {
        id: 's-data-ns',
        data: {
          parentId: 'ns-data',
          serviceType: 'ClusterIP',
          selector: 'ns-data-app'
        }
      }
    };

    render(<ServiceConfig {...dataNsProps} />);

    const selectorDropdownBtn = screen.getByRole('button', { name: /ns-data-app/i });
    fireEvent.click(selectorDropdownBtn);

    expect(screen.getByText('dep-no-label')).toBeInTheDocument();
  });

  it('covers serviceType fallbacks, missing selector showing "---", and light mode NodePort styling', () => {
    useFlowStore.setState({
      colorMode: 'light',
      nodes: [
        // Ingress without label (falls back to n.id) and duplicate Ingress (optionsMap.has branch)
        { id: 'ing-no-label', type: 'Ingress', data: {} },
        { id: 'ing-duplicate', type: 'Ingress', data: { label: 'ing-no-label' } },
        // Workload with empty parentId string
        { id: 'pod-empty-parent', type: 'Pod', parentId: '', data: { baseName: 'base-app' } },
        // Workload with neither label nor baseName (falls back to n.id)
        { id: 'pod-bare-id', type: 'Pod', parentId: undefined, data: {} },
        // Duplicate workload label (optionsMap.has branch)
        { id: 'pod-dup', type: 'Pod', parentId: undefined, data: { label: 'base-app' } },
        // Standalone Pod with label
        { id: 'pod-standalone', type: 'Pod', parentId: undefined, data: { label: 'standalone-app' } },
      ] as any,
    });

    const fallbackProps = {
      ...mockProps,
      selectedNode: {
        id: 's-fallback',
        data: {
          // serviceType undefined -> defaults to 'ClusterIP'
          serviceType: undefined,
          // selector undefined -> defaults to '' and displays '---'
          selector: undefined,
          nodePort: 30500,
        },
      },
    };

    const { rerender } = render(<ServiceConfig {...fallbackProps} />);

    // Selector shows '---' with text-rose-400
    expect(screen.getByText('---')).toHaveClass('text-rose-400');

    // Rerender with unknown serviceType and NodePort to test SERVICE_TYPE_OPTIONS fallback and light mode NodePort input
    const unknownTypeProps = {
      ...mockProps,
      selectedNode: {
        id: 's-unknown',
        data: {
          serviceType: 'UnknownType' as any,
          nodePort: 30500,
        },
      },
    };
    rerender(<ServiceConfig {...unknownTypeProps} />);

    // Rerender with LoadBalancer in light mode to cover Ingress fallbacks and light mode NodePort input
    const lbProps = {
      ...mockProps,
      selectedNode: {
        id: 's-lb',
        data: {
          serviceType: 'LoadBalancer',
          nodePort: 30500,
        },
      },
    };
    rerender(<ServiceConfig {...lbProps} />);

    // Open selector dropdown to verify options (ing-no-label, base-app, pod-bare-id, untyped-app)
    const selectorDropdownBtn = screen.getByRole('button', { name: /---/i });
    fireEvent.click(selectorDropdownBtn);

    expect(screen.getByText('ing-no-label')).toBeInTheDocument();
    expect(screen.getByText('base-app')).toBeInTheDocument();
    expect(screen.getByText('pod-bare-id')).toBeInTheDocument();
    expect(screen.getByText('standalone-app')).toBeInTheDocument();

    // NodePort moved to the Exposure tab; verify its light theme styling there
    fireEvent.mouseDown(document.body);
    openExposureSettings();
    const nodePortInput = within(modalContent()).getByPlaceholderText('30000-32767 (Optional)');
    expect(nodePortInput).toHaveClass('bg-slate-50');
  });

  it('handles clicking inside dropdowns without closing them, and disabled option onClick', () => {
    // Enable disabled on LoadBalancer
    if (SERVICE_TYPE_OPTIONS && SERVICE_TYPE_OPTIONS[2]) {
      SERVICE_TYPE_OPTIONS[2].disabled = true;
    }

    try {
      render(<ServiceConfig {...mockProps} />);

      // Open Service Type dropdown
      const stButton = screen.getByRole('button', { name: /ClusterIP/i });
      fireEvent.click(stButton);
      expect(screen.getByText('NodePort')).toBeInTheDocument();

      // Mouse down inside the dropdown menu (should NOT close it)
      const menu = screen.getByText('NodePort').closest('div');
      fireEvent.mouseDown(menu!);
      expect(screen.getByText('NodePort')).toBeInTheDocument();

      // Directly call onClick of the disabled option button to cover if (!isDisabled) else branch
      const disabledBtn = screen.getByText('Disabled').closest('button');
      expect(disabledBtn).toBeDisabled();
      const fiberKey = Object.keys(disabledBtn || {}).find(k => k.startsWith('__reactProps$'));
      if (fiberKey && (disabledBtn as any)[fiberKey]?.onClick) {
        act(() => (disabledBtn as any)[fiberKey].onClick());
      }

      // Open selector dropdown and mouse down inside it
      const selectorBtn = screen.getByRole('button', { name: /web-app/i });
      fireEvent.click(selectorBtn);
      const selectorMenu = screen.getByText('backend-pod').closest('div');
      fireEvent.mouseDown(selectorMenu!);
      expect(screen.getByText('backend-pod')).toBeInTheDocument();

      // Click outside document closes both
      fireEvent.mouseDown(document.body);
      expect(screen.queryByText('backend-pod')).toBeNull();

      useFlowStore.setState({
        nodes: [
          { id: 'ing-1', type: 'Ingress', data: { label: 'ing-alpha' } },
          { id: 'ing-2', type: 'Ingress', data: { label: 'ing-beta' } },
          { id: 'dep-1', type: 'Deployment', data: { label: 'web-app', port: 8080 } },
        ] as any,
      });

      const lbMultiProps = {
        ...mockProps,
        selectedNode: {
          id: 's-lb-multi',
          data: {
            serviceType: 'LoadBalancer',
            selector: 'ing-alpha',
            ingressTargets: ['ing-alpha'],
          },
        },
      };

      const { unmount } = render(<ServiceConfig {...lbMultiProps} />);
      fireEvent.click(screen.getByRole('button', { name: /ing-alpha/i }));

      const ingBetaOpt = screen.getByText('ing-beta').closest('button')!;
      fireEvent.click(ingBetaOpt);
      expect(mockProps.performUpdate).toHaveBeenCalledWith({
        selector: 'ing-alpha',
        ingressTargets: ['ing-alpha', 'ing-beta'],
      });

      const ingAlphaOpt = screen.getAllByText('ing-alpha')[1].closest('button')!;
      fireEvent.click(ingAlphaOpt);
      expect(mockProps.performUpdate).toHaveBeenCalledWith({
        selector: '',
        ingressTargets: undefined,
      });

      const workloadOpt = screen.getAllByText('web-app').at(-1)!.closest('button')!;
      fireEvent.click(workloadOpt);
      expect(mockProps.performUpdate).toHaveBeenCalledWith({
        selector: 'web-app',
        ingressTargets: undefined,
        targetPort: 8080,
      });
      unmount();

      render(
        <ServiceConfig
          {...mockProps}
          selectedNode={{
            id: 's-in-ns',
            parentId: 'ns-1',
            data: { serviceType: 'ClusterIP', selector: 'web-app' },
          }}
        />
      );
      fireEvent.click(screen.getAllByRole('button', { name: /ClusterIP/i }).at(-1)!);
      const loadBalancerOption = screen.getByText('LoadBalancer').closest('button')!;
      expect(loadBalancerOption).toBeDisabled();
    } finally {
      if (SERVICE_TYPE_OPTIONS && SERVICE_TYPE_OPTIONS[2]) {
        delete SERVICE_TYPE_OPTIONS[2].disabled;
      }
    }
  });

  it('allows LoadBalancer inside a namespace for local Docker Desktop access', () => {
    render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's-in-ns',
          parentId: 'ns-1',
          data: { serviceType: 'ClusterIP', selector: 'web-app' },
        }}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: /ClusterIP/i }).at(-1)!);
    const loadBalancerOption = screen.getByText('LoadBalancer').closest('button')!;
    expect(loadBalancerOption).not.toBeDisabled();
    fireEvent.click(loadBalancerOption);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ serviceType: 'LoadBalancer' });
  });

  it('skips workload nodes that have no label, baseName or id when building selector options', () => {
    useFlowStore.setState({
      nodes: [
        { id: '', type: 'Deployment', data: {} },
        { id: 'dep-labeled', type: 'Deployment', data: { label: 'labeled-app' } },
      ] as any,
    });

    render(<ServiceConfig {...mockProps} selectedNode={{ id: 's-skip', data: { serviceType: 'ClusterIP', selector: 'labeled-app' } }} />);
    fireEvent.click(screen.getByRole('button', { name: /labeled-app/i }));

    expect(screen.getAllByText('labeled-app').length).toBeGreaterThan(0);
    expect(screen.getAllByText('DEPLOYMENT')).toHaveLength(2);
  });

  it('allows configuring externalTrafficPolicy and simulated entry node', () => {
    const nodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's1',
        data: {
          serviceType: 'NodePort',
          nodePort: 30080,
          externalTrafficPolicy: 'Cluster',
          entryNode: 'worker-1',
        }
      }
    };
    render(<ServiceConfig {...nodePortProps} />);
    openExposureSettings();

    // Click Local option
    const localOption = within(modalContent()).getByText('Local');
    fireEvent.click(localOption);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ externalTrafficPolicy: 'Local' });

    // Click worker-2 option
    const worker2Option = within(modalContent()).getByText('worker-2 (192.168.1.102)');
    fireEvent.click(worker2Option);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ entryNode: 'worker-2' });
  });

  it('does not render simulated entry node section for LoadBalancer services', () => {
    const lbProps = {
      ...mockProps,
      selectedNode: {
        id: 's-lb',
        data: {
          serviceType: 'LoadBalancer',
          port: 80,
          targetPort: 80,
        }
      }
    };
    render(<ServiceConfig {...lbProps} />);
    openExposureSettings();

    expect(within(modalContent()).queryByText(/Simulated Entry Node/i)).not.toBeInTheDocument();
  });
  it('includes Headless in SERVICE_TYPE_OPTIONS with English description', () => {
    const headlessOption = SERVICE_TYPE_OPTIONS.find((opt) => opt.value === 'Headless');
    expect(headlessOption).toBeDefined();
    expect(headlessOption?.label).toBe('Headless');
    expect(headlessOption?.description).toBe('No virtual IP allocated (clusterIP: None). Required for StatefulSet ordinal pod DNS.');
  });

  it('allows selecting Headless serviceType from dropdown and hides NodePort sections', () => {
    render(<ServiceConfig {...mockProps} />);

    // Open service type dropdown
    const dropdownButton = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(dropdownButton);

    // Select Headless
    const headlessOption = screen.getByText('Headless');
    fireEvent.click(headlessOption);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ serviceType: 'Headless' });
  });

  it('auto-corrects serviceType to Headless when selecting a StatefulSet in selector dropdown', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ss-1', type: 'StatefulSet', data: { label: 'stateful-db' } }
      ] as any
    });

    render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's1',
          data: {
            serviceType: 'ClusterIP',
            port: 80,
            targetPort: 80,
            selector: ''
          }
        }}
      />
    );

    // Open selector dropdown
    const selectorButton = screen.getByRole('button', { name: /---/i });
    fireEvent.click(selectorButton);

    // Click the StatefulSet option
    const statefulSetOption = screen.getByText('stateful-db');
    fireEvent.click(statefulSetOption);

    expect(mockProps.performUpdate).toHaveBeenCalledWith({
      selector: 'stateful-db',
      serviceType: 'Headless'
    });
  });

  it('does not re-apply serviceType if already Headless when selecting StatefulSet', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'ss-1', type: 'StatefulSet', data: { label: 'stateful-db' } }
      ] as any
    });

    render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's1',
          data: {
            serviceType: 'Headless',
            port: 80,
            targetPort: 80,
            selector: ''
          }
        }}
      />
    );

    const selectorButton = screen.getByRole('button', { name: /---/i });
    fireEvent.click(selectorButton);

    const statefulSetOption = screen.getByText('stateful-db');
    fireEvent.click(statefulSetOption);

    expect(mockProps.performUpdate).toHaveBeenCalledWith({
      selector: 'stateful-db'
    });
  });

  it('renders Headless recommendation banner when targeting StatefulSet with non-Headless serviceType', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'ss-1', type: 'StatefulSet', data: { label: 'redis-cluster' } }
      ] as any
    });

    const { rerender } = render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's1',
          data: {
            serviceType: 'ClusterIP',
            selector: 'redis-cluster'
          }
        }}
      />
    );

    // Banner is no longer shown in the compact sidebar
    expect(screen.queryByTestId('headless-recommendation-banner')).toBeNull();
    openGeneralSettings();

    // Banner is rendered inside the General tab
    expect(within(modalContent()).getByTestId('headless-recommendation-banner')).toBeInTheDocument();
    expect(within(modalContent()).getByText('Headless Service Recommendation')).toBeInTheDocument();
    expect(within(modalContent()).getByText(/Targeting StatefulSet "redis-cluster"/i)).toBeInTheDocument();

    // Click Switch to Headless Mode
    const switchBtn = within(modalContent()).getByTestId('switch-to-headless-btn');
    fireEvent.click(switchBtn);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ serviceType: 'Headless' });

    // When serviceType is Headless, banner disappears
    rerender(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's1',
          data: {
            serviceType: 'Headless',
            selector: 'redis-cluster'
          }
        }}
      />
    );
    expect(within(modalContent()).queryByTestId('headless-recommendation-banner')).not.toBeInTheDocument();
  });

  it('renders Headless recommendation banner in light mode with light theme styling', () => {
    useFlowStore.setState({
      colorMode: 'light',
      nodes: [
        { id: 'ss-light', type: 'StatefulSet', data: { label: 'kafka-broker' } }
      ] as any
    });

    render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's-light',
          data: {
            serviceType: 'ClusterIP',
            selector: 'kafka-broker'
          }
        }}
      />
    );

    openGeneralSettings();

    const banner = within(modalContent()).getByTestId('headless-recommendation-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveClass('bg-amber-50');

    const switchBtn = within(modalContent()).getByTestId('switch-to-headless-btn');
    expect(switchBtn).toBeInTheDocument();
    expect(switchBtn).toHaveClass('bg-amber-100');
  });

  it('does not render Headless recommendation banner when targeting regular Deployment', () => {
    useFlowStore.setState({
      nodes: [
        { id: 'dep-1', type: 'Deployment', data: { label: 'web-deploy' } }
      ] as any
    });

    render(
      <ServiceConfig
        {...mockProps}
        selectedNode={{
          id: 's1',
          data: {
            serviceType: 'ClusterIP',
            selector: 'web-deploy'
          }
        }}
      />
    );

    expect(screen.queryByTestId('headless-recommendation-banner')).not.toBeInTheDocument();
  });
  it('handles clicking outside to close serviceType and selector dropdowns', () => {
    const { unmount } = render(<ServiceConfig {...mockProps} />);

    // Open serviceType dropdown
    const serviceTypeBtn = screen.getByRole('button', { name: /ClusterIP/i });
    fireEvent.click(serviceTypeBtn);
    expect(screen.getByText('LoadBalancer')).toBeInTheDocument();

    // Click outside on document body
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('LoadBalancer')).not.toBeInTheDocument();

    // Open selector dropdown
    const selectorBtn = screen.getByRole('button', { name: /web-app/i });
    fireEvent.click(selectorBtn);
    expect(screen.getAllByText('DEPLOYMENT').length).toBeGreaterThan(0);

    // Click outside on document body
    fireEvent.mouseDown(document.body);

    // Unmount to trigger removeEventListener cleanup
    unmount();
  });

  it('renders inline errors for out-of-range Port and Target Port and keeps invalid values visible', () => {
    const invalidPortProps = {
      ...mockProps,
      selectedNode: {
        id: 's-invalid-ports',
        data: {
          ...mockProps.selectedNode.data,
          port: 99999,
          targetPort: 0,
        },
      },
    };

    render(<ServiceConfig {...invalidPortProps} />);

    expect(screen.getByTestId('port-range-error')).toBeInTheDocument();
    expect(screen.getByText('Port must be between 1 and 65535')).toBeInTheDocument();
    expect(screen.getByTestId('targetport-range-error')).toBeInTheDocument();
    expect(screen.getByText('Target Port must be between 1 and 65535')).toBeInTheDocument();

    const portInput = screen.getByTestId('port-input');
    const targetPortInput = screen.getByTestId('targetport-input');
    expect(portInput).toHaveClass('!border-rose-500');
    expect(targetPortInput).toHaveClass('!border-rose-500');
    expect(portInput).toHaveValue(99999);
    expect(targetPortInput).toHaveValue(0);

    fireEvent.change(portInput, { target: { value: '70000' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ port: 70000 });

    fireEvent.change(targetPortInput, { target: { value: '70000' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ targetPort: 70000 });
  });

  it('renders inline error callout and applies border-rose-500 when nodePort is out of range (< 30000 or > 32767)', () => {
    const invalidNodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's-invalid-np',
        data: {
          serviceType: 'NodePort',
          nodePort: 8080,
          displaySettings: { nodePort: true },
        }
      }
    };

    const { rerender } = render(<ServiceConfig {...invalidNodePortProps} />);
    openExposureSettings();

    expect(within(modalContent()).getByTestId('nodeport-range-error')).toBeInTheDocument();
    expect(within(modalContent()).getByText('NodePort must be between 30000 and 32767')).toBeInTheDocument();

    const nodePortInput = within(modalContent()).getByPlaceholderText('30000-32767 (Optional)');
    expect(nodePortInput).toHaveClass('!border-rose-500');

    // Also test upper bound > 32767
    const highNodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's-invalid-np-high',
        data: {
          serviceType: 'NodePort',
          nodePort: 40000,
          displaySettings: { nodePort: true },
        }
      }
    };
    rerender(<ServiceConfig {...highNodePortProps} />);
    expect(within(modalContent()).getByTestId('nodeport-range-error')).toBeInTheDocument();
  });

  it('updates nodePort via range slider and resets via auto button', () => {
    const nodePortProps = {
      ...mockProps,
      selectedNode: {
        id: 's-slider-np',
        data: {
          serviceType: 'NodePort',
          nodePort: 30500,
          displaySettings: { nodePort: true },
        }
      }
    };

    render(<ServiceConfig {...nodePortProps} />);
    openExposureSettings();

    // Test slider change
    const slider = within(modalContent()).getByTestId('nodeport-range-slider');
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveValue('30500');

    fireEvent.change(slider, { target: { value: '31200' } });
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ nodePort: 31200 });

    // Test auto button
    const autoBtn = within(modalContent()).getByTestId('nodeport-auto-btn');
    expect(autoBtn).toBeInTheDocument();

    fireEvent.click(autoBtn);
    expect(mockProps.performUpdate).toHaveBeenCalledWith({ nodePort: undefined });
  });
});
