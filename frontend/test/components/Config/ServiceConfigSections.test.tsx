import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  ServiceValidationSummary,
  ServiceNodePortSection,
  ServiceHeadlessSection,
  ServiceExposureSection,
} from '@/components/Config/ServiceConfigSections';
import { useFlowStore } from '@/store';

describe('ServiceConfigSections edge cases', () => {
  const baseProps = {
    selectedNode: { id: 'svc-edge', type: 'Service', data: {} },
    performUpdate: vi.fn(),
    toggleVisibility: vi.fn(),
    toggleYaml: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark', nodes: [] });
  });

  it('reports an out-of-range target port in the validation summary', () => {
    render(
      <ServiceValidationSummary
        selectedNode={{ id: 'svc-edge', type: 'Service', data: { serviceType: 'ClusterIP', port: 80, targetPort: 'not-a-port' } }}
      />
    );

    const summary = screen.getByTestId('service-validation-summary');
    expect(summary).toHaveTextContent('Target Port must be between 1 and 65535.');
  });

  it('defaults the service type to ClusterIP when collecting validation issues', () => {
    render(
      <ServiceValidationSummary
        selectedNode={{ id: 'svc-edge', type: 'Service', data: { port: 80, targetPort: 8080 } }}
      />
    );

    expect(screen.getByTestId('service-validation-summary')).toHaveTextContent(
      'Service configuration looks valid'
    );
  });

  it('renders nothing when the NodePort section receives a node without a service type', () => {
    const { container } = render(<ServiceNodePortSection {...baseProps} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the exposure section receives a node without a service type', () => {
    const { container } = render(<ServiceExposureSection {...baseProps} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('defaults the Headless section service type while keeping the recommendation visible', () => {
    useFlowStore.setState({
      nodes: [{ id: 'ss-1', type: 'StatefulSet', data: { label: 'web-app' } }] as any,
    });

    render(
      <ServiceHeadlessSection
        {...baseProps}
        selectedNode={{ id: 'svc-edge', type: 'Service', data: { selector: 'web-app' } }}
      />
    );

    expect(screen.getByTestId('headless-recommendation-banner')).toHaveTextContent(
      'Targeting StatefulSet "web-app"'
    );
  });

  it('falls back to an empty target selector when the selector is cleared during render', () => {
    useFlowStore.setState({
      nodes: [{ id: 'ss-1', type: 'StatefulSet', data: { label: 'web-app' } }] as any,
    });

    // The guard reads the selector first (truthy), then the banner read returns '' so the
    // defensive `|| ''` fallback can be exercised without hiding the banner entirely.
    let selectorReads = 0;
    const data = {
      get selector() {
        selectorReads += 1;
        return selectorReads === 1 ? 'web-app' : '';
      },
    };

    render(
      <ServiceHeadlessSection
        {...baseProps}
        selectedNode={{ id: 'svc-edge', type: 'Service', data } as any}
      />
    );

    expect(selectorReads).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('headless-recommendation-banner')).toHaveTextContent(
      'Targeting StatefulSet ""'
    );
  });
});
