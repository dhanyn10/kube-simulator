import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ServiceSettingsModal } from '@/components/Modals/ServiceSettingsModal';
import { useFlowStore } from '@/store';

describe('ServiceSettingsModal', () => {
  const performUpdate = vi.fn();
  const onClose = vi.fn();
  const toggleVisibility = vi.fn();
  const toggleYaml = vi.fn();

  const mockNode = {
    id: 'svc-1',
    type: 'Service',
    data: {
      label: 'web-service',
      serviceType: 'ClusterIP',
      port: 80,
      targetPort: 8080,
      selector: 'web-app',
    },
  };

  const renderModal = (initialTab: 'general' | 'exposure' = 'general', selectedNode = mockNode) =>
    render(
      <ServiceSettingsModal
        isOpen
        onClose={onClose}
        initialTab={initialTab}
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

  const content = () => screen.getByTestId('service-settings-modal-content');

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'dep-1', type: 'Deployment', data: { label: 'web-app' } },
        { id: 'ss-1', type: 'StatefulSet', data: { label: 'redis-cluster' } },
      ] as any,
    });
  });

  it('opens on General with the core Service fields and a validation summary', () => {
    renderModal();

    expect(within(content()).getByTestId('service-tab-general')).toHaveAttribute('aria-pressed', 'true');
    expect(within(content()).getByTestId('port-input')).toHaveValue(80);
    expect(within(content()).getByTestId('targetport-input')).toHaveValue(8080);
    expect(within(content()).getByText('web-app')).toBeInTheDocument();
    expect(within(content()).getByTestId('service-validation-summary')).toBeInTheDocument();
    expect(within(content()).queryByTestId('nodeport-range-slider')).toBeNull();
  });

  it('switches to Exposure for NodePort, traffic policy and simulated entry node', () => {
    renderModal('exposure', {
      ...mockNode,
      data: { ...mockNode.data, serviceType: 'NodePort', nodePort: 30080, externalTrafficPolicy: 'Local', entryNode: 'worker-1' },
    });

    expect(within(content()).getByTestId('service-tab-exposure')).toHaveAttribute('aria-pressed', 'true');
    expect(within(content()).getByTestId('nodeport-range-slider')).toHaveValue('30080');
    expect(within(content()).queryByText('Cluster Policy Behavior')).toBeNull();
    expect(within(content()).getByText('Local Policy Behavior')).toBeInTheDocument();
    expect(within(content()).getByText(/Simulated Entry Node/i)).toBeInTheDocument();
    expect(within(content()).queryByTestId('port-input')).toBeNull();
  });

  it('keeps the Exposure tab empty for ClusterIP services', () => {
    renderModal('exposure');

    expect(within(content()).queryByText('NodePort')).toBeNull();
    expect(within(content()).queryByText('externalTrafficPolicy')).toBeNull();
  });

  it('reports port and StatefulSet issues in the validation summary', () => {
    renderModal('general', {
      ...mockNode,
      data: { ...mockNode.data, port: 99999, selector: 'redis-cluster' },
    });

    const summary = within(content()).getByTestId('service-validation-summary');
    expect(within(summary).getByText('Port must be between 1 and 65535.')).toBeInTheDocument();
    expect(within(summary).getByText('StatefulSet target requires a Headless Service (clusterIP: None).')).toBeInTheDocument();
  });

  it('closes from the Done footer button', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });
});
