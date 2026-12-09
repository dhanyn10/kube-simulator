import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { IngressPathsForm } from '@/components/Config/IngressPathsForm';
import { useFlowStore } from '@/store';

const service = (id: string, label: string, port?: number) => ({
  id,
  type: 'Service',
  data: { label, ...(port === undefined ? {} : { port }) },
});

const renderForm = (
  selectedNode: any,
  nodes: any[],
  colorMode: 'dark' | 'light',
  extraProps: Partial<{ performUpdate: (updates: any) => void; onSaved: () => void }> = {}
) => {
  useFlowStore.setState({ nodes: nodes as any, colorMode });
  const performUpdate = extraProps.performUpdate ?? vi.fn();
  const onSaved = extraProps.onSaved ?? vi.fn();
  const utils = render(
    <IngressPathsForm selectedNode={selectedNode} performUpdate={performUpdate} onSaved={onSaved} />
  );
  return { ...utils, performUpdate, onSaved };
};

describe('IngressPathsForm', () => {
  beforeEach(() => {
    useFlowStore.setState({ nodes: [], colorMode: 'dark' });
  });

  it('renders duplicate warnings and field errors for dark mode rows', () => {
    const selectedNode = {
      id: 'ing-1',
      data: {
        ingressPaths: [
          { id: 'r1', path: 'bad path', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r2', path: '/dup', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r3', path: '/dup', pathType: 'Prefix', serviceName: '', servicePort: undefined },
          { id: 'r4', path: undefined, pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
        ],
      },
    };

    renderForm(selectedNode, [service('svc-web', 'web', 81)], 'dark');

    expect(screen.getByText(/Duplicate path detected/)).toBeInTheDocument();
    expect(screen.getByTestId('path-error-r1')).toHaveTextContent('Spaces are not allowed.');
    expect(screen.getByTestId('service-error-r3')).toHaveTextContent('Select a target Service.');
    // r4 has no path -> normalized to "/" for duplicate tracking without an error.
    expect(screen.queryByTestId('path-error-r4')).toBeNull();
  });

  it('renders error, warning, and default tones in light mode', () => {
    const selectedNode = {
      id: 'ing-2',
      data: {
        ingressPaths: [
          { id: 'r1', path: 'bad path', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r2', path: '/dup', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r3', path: '/dup', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r4', path: '/ok', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
        ],
      },
    };

    const { container } = renderForm(selectedNode, [service('svc-web', 'web', 81)], 'light');

    expect(screen.getByText(/Duplicate path detected/)).toBeInTheDocument();
    expect(container.querySelector('#path-input-r1')?.className).toContain('bg-red-50/40');
    expect(container.querySelector('#path-input-r2')?.className).toContain('bg-amber-50/40');
    expect(container.querySelector('#path-input-r4')?.className).toContain('bg-white');
  });

  it('shows the empty-service option and builds a default row without backend data', () => {
    const selectedNode = { id: 'ing-empty', data: {} };

    renderForm(selectedNode, [], 'dark');

    expect(screen.getByText('No ClusterIP Services')).toBeInTheDocument();
    expect(screen.getByLabelText('Path #1')).toBeInTheDocument();
    expect((screen.getByLabelText('Port') as HTMLInputElement).value).toBe('80');

    // Add Path with no available services -> empty default service.
    fireEvent.click(screen.getByText('Add Path'));
    expect(screen.getByLabelText('Path #2')).toBeInTheDocument();
  });

  it('derives the primary service and port from available ClusterIP services', () => {
    const selectedNode = { id: 'ing-api', data: {} };

    renderForm(selectedNode, [service('svc-api', 'api', 8080)], 'dark');

    const select = screen.getByLabelText(/Target Service/) as HTMLSelectElement;
    expect(select.value).toBe('api');
    expect((screen.getByLabelText('Port') as HTMLInputElement).value).toBe('8080');
  });

  it('falls back to the service id when the label is empty and defaults the port to 80', () => {
    const selectedNode = { id: 'ing-plain', data: { backendServiceName: 'svc-plain' } };

    renderForm(selectedNode, [service('svc-plain', '')], 'dark');

    const select = screen.getByLabelText(/Target Service/) as HTMLSelectElement;
    expect(select.value).toBe('svc-plain');
    expect((screen.getByLabelText('Port') as HTMLInputElement).value).toBe('80');
  });

  it('updates service and port fields and adds rows when services exist', () => {
    const selectedNode = {
      id: 'ing-3',
      data: {
        ingressPaths: [
          { id: 'r1', path: '/ok', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r2', path: '/exact', pathType: 'Exact', serviceName: 'web', servicePort: 80 },
        ],
      },
    };

    const { container } = renderForm(selectedNode, [service('svc-web', 'web', 81)], 'dark');

    // Exact rows render the amber path-type badge.
    expect(container.querySelector('[aria-label="Path type Exact for path 2"]')).toBeInTheDocument();

    // Selecting the empty service clears the port (handleUpdate fallback).
    fireEvent.change(container.querySelector('#service-select-r1')!, { target: { value: '' } });
    expect((container.querySelector('#port-input-r1') as HTMLInputElement).value).toBe('80');

    // Typing a port stores the parsed number.
    fireEvent.change(container.querySelector('#port-input-r1')!, { target: { value: '9000' } });
    expect((container.querySelector('#port-input-r1') as HTMLInputElement).value).toBe('9000');

    // Clearing the port maps the empty input to undefined.
    fireEvent.change(container.querySelector('#port-input-r1')!, { target: { value: '' } });
    expect((container.querySelector('#port-input-r1') as HTMLInputElement).value).toBe('');

    // Add Path with available services keeps the first service.
    fireEvent.click(screen.getByText('Add Path'));
    expect(screen.getByLabelText('Path #3')).toBeInTheDocument();
  });

  it('normalizes rows when saving', () => {
    const selectedNode = {
      id: 'ing-4',
      data: {
        ingressPaths: [
          { id: '', path: '', pathType: '', serviceName: 'web', servicePort: 80 },
        ],
      },
    };

    const { performUpdate, onSaved } = renderForm(
      selectedNode,
      [service('svc-web', 'web', 81)],
      'dark'
    );

    fireEvent.click(screen.getByText('Save Paths'));

    expect(performUpdate).toHaveBeenCalledWith({
      ingressPaths: [
        {
          id: 'ingress-path-0',
          path: '/',
          pathType: 'Prefix',
          serviceName: 'web',
          servicePort: 80,
        },
      ],
      ingressPath: '/',
      backendServiceName: 'web',
      servicePort: 80,
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it('does not save while the form is blocked', () => {
    const selectedNode = {
      id: 'ing-5',
      data: {
        ingressPaths: [
          { id: 'r1', path: '/dup', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
          { id: 'r2', path: '/dup', pathType: 'Prefix', serviceName: 'web', servicePort: 80 },
        ],
      },
    };

    const { performUpdate } = renderForm(selectedNode, [service('svc-web', 'web', 81)], 'dark');

    const saveButton = screen.getByText('Save Paths') as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    fireEvent.click(saveButton);
    expect(performUpdate).not.toHaveBeenCalled();
  });
});
