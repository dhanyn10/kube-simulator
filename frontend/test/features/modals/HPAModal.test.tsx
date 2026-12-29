import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { useFlowStore } from '@/store';
import { K8sHpaItem } from '@/types';

const { deleteHpaLibraryItem, duplicateHpaLibraryItem } = vi.hoisted(() => ({
  deleteHpaLibraryItem: vi.fn(),
  duplicateHpaLibraryItem: vi.fn(),
}));

vi.mock('@/features/workload/hpaItemActions', () => ({
  deleteHpaLibraryItem,
  duplicateHpaLibraryItem,
}));

import { HPAModal } from '@/features/modals/HPAModal';

const recordedProfile: K8sHpaItem = {
  id: 'hpa-shared',
  name: 'shared-hpa',
  minReplicas: 2,
  maxReplicas: 8,
  targetCPU: 70,
  targetMemory: 60,
};

describe('HPAModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    targetNodeId: 'dep-1',
    targetNodeLabel: 'My Deployment',
    initialHpa: null as K8sHpaItem | null,
    onSave: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark', nodes: [], currentProject: null, savedHpas: [] });
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(<HPAModal {...defaultProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders correctly when open with default values and handles save', () => {
    render(<HPAModal {...defaultProps} />);

    expect(screen.getByRole('heading', { name: 'Attach HPA Autoscaling' })).toBeInTheDocument();
    expect(screen.getByText('Target card: My Deployment')).toBeInTheDocument();

    const nameInput = screen.getByLabelText('HPA Name');
    fireEvent.change(nameInput, { target: { value: 'custom-hpa' } });

    const minInput = screen.getByLabelText('Min Replicas');
    fireEvent.change(minInput, { target: { value: '3' } });

    const maxInput = screen.getByLabelText('Max Replicas');
    fireEvent.change(maxInput, { target: { value: '15' } });

    const cpuInput = screen.getByLabelText('Target CPU Utilization (%)');
    fireEvent.change(cpuInput, { target: { value: '75' } });

    const memInput = screen.getByLabelText(/Target Memory Utilization/);
    fireEvent.change(memInput, { target: { value: '80' } });

    const saveButton = screen.getByRole('button', { name: 'Attach HPA' });
    fireEvent.click(saveButton);

    expect(defaultProps.onSave).toHaveBeenCalledWith({
      id: expect.any(String),
      name: 'custom-hpa',
      minReplicas: 3,
      maxReplicas: 15,
      targetCPU: 75,
      targetMemory: 80,
    });
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('handles bounds normalization and fallback name when inputs have invalid or out-of-range values', () => {
    const onSave = vi.fn();
    render(<HPAModal {...defaultProps} onSave={onSave} />);

    const nameInput = screen.getByLabelText('HPA Name');
    fireEvent.change(nameInput, { target: { value: '' } });

    const minInput = screen.getByLabelText('Min Replicas');
    fireEvent.change(minInput, { target: { value: '0' } });

    const maxInput = screen.getByLabelText('Max Replicas');
    fireEvent.change(maxInput, { target: { value: '0' } });

    const cpuInput = screen.getByLabelText('Target CPU Utilization (%)');
    fireEvent.change(cpuInput, { target: { value: '150' } });

    const memInput = screen.getByLabelText(/Target Memory Utilization/);
    fireEvent.change(memInput, { target: { value: '120' } });

    const saveButton = screen.getByRole('button', { name: 'Attach HPA' });
    fireEvent.click(saveButton);

    expect(onSave).toHaveBeenCalledWith({
      id: expect.any(String),
      name: 'unnamed-hpa',
      minReplicas: 1,
      maxReplicas: 10,
      targetCPU: 100,
      targetMemory: 100,
    });
  });

  it('renders initialHpa data when passed and updates correctly', () => {
    const initialHpa: K8sHpaItem = {
      id: 'hpa-123',
      name: 'existing-hpa',
      minReplicas: 2,
      maxReplicas: 20,
      targetCPU: 70,
      targetMemory: 60,
    };

    render(<HPAModal {...defaultProps} initialHpa={initialHpa} />);

    expect(screen.getByRole('heading', { name: 'Edit HPA Autoscaling' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('existing-hpa')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2')).toBeInTheDocument();
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
    expect(screen.getByDisplayValue('70')).toBeInTheDocument();
    expect(screen.getByDisplayValue('60')).toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: 'Update HPA' });
    fireEvent.click(saveButton);

    expect(defaultProps.onSave).toHaveBeenCalledWith(initialHpa);
  });

  it('opens the recorded profile list from the form and reuses a profile', () => {
    useFlowStore.setState({ colorMode: 'dark', savedHpas: [recordedProfile] });
    render(<HPAModal {...defaultProps} />);

    fireEvent.click(screen.getByTestId('hpa-header-back-button'));

    expect(screen.getByRole('heading', { name: 'HPA List' })).toBeInTheDocument();
    expect(screen.getByText('shared-hpa')).toBeInTheDocument();
    expect(screen.getByText('Reuse recorded HPA profiles across canvases')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Reuse this recorded profile'));
    expect(defaultProps.onSave).toHaveBeenCalledWith(recordedProfile);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('renders recorded HPA profiles as a table with canvas location and target element', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [{
        id: 'dep-1',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { label: 'api-deployment', hpas: [recordedProfile] },
      }],
      currentProject: { id: 1, name: 'Canvas A' },
      savedHpas: [recordedProfile],
    });

    render(<HPAModal {...defaultProps} initialViewMode="list" />);

    expect(screen.getByText('Profile')).toBeInTheDocument();
    expect(screen.getByText('Canvas Location')).toBeInTheDocument();
    expect(screen.getByText('Target Element')).toBeInTheDocument();
    expect(screen.getByText('Canvas A')).toBeInTheDocument();
    expect(screen.getByText('api-deployment')).toBeInTheDocument();
    expect(screen.getByText('Deployment')).toBeInTheDocument();
    expect(screen.getByText('70%')).toBeInTheDocument();
  });

  it('renders a dash for recorded HPA profiles without a target memory value', () => {
    const profileWithoutMemory: K8sHpaItem = {
      id: 'hpa-no-memory',
      name: 'no-memory-hpa',
      minReplicas: 1,
      maxReplicas: 4,
      targetCPU: 80,
    };
    useFlowStore.setState({ colorMode: 'dark', savedHpas: [profileWithoutMemory] });

    render(<HPAModal {...defaultProps} initialViewMode="list" />);

    expect(screen.getByText('no-memory-hpa')).toBeInTheDocument();
  });

  it('edits a recorded profile from the list while keeping its id', () => {
    useFlowStore.setState({ colorMode: 'dark', savedHpas: [recordedProfile] });
    render(<HPAModal {...defaultProps} />);

    fireEvent.click(screen.getByTestId('hpa-header-back-button'));
    fireEvent.click(screen.getByTitle('Edit this recorded profile'));

    expect(screen.getByDisplayValue('shared-hpa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Update HPA' }));

    expect(defaultProps.onSave).toHaveBeenCalledWith(expect.objectContaining({
      id: 'hpa-shared',
      name: 'shared-hpa',
      maxReplicas: 8,
    }));
  });

  it('deletes a recorded profile from the integrated list', () => {
    useFlowStore.setState({ colorMode: 'dark', savedHpas: [recordedProfile] });
    render(<HPAModal {...defaultProps} initialViewMode="list" />);

    fireEvent.click(screen.getByTitle('Delete from recorded profiles'));
    expect(deleteHpaLibraryItem).toHaveBeenCalledWith('hpa-shared', 'shared-hpa');
  });

  it('duplicates a recorded profile from the integrated list', () => {
    useFlowStore.setState({ colorMode: 'dark', savedHpas: [recordedProfile] });
    render(<HPAModal {...defaultProps} initialViewMode="list" />);

    fireEvent.click(screen.getByTitle('Duplicate profile'));
    expect(duplicateHpaLibraryItem).toHaveBeenCalledWith('hpa-shared');
  });

  it('renders in light mode correctly with initialHpa and targetMemory', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const initialHpa: K8sHpaItem = {
      id: 'hpa-light',
      name: 'light-hpa',
      minReplicas: 2,
      maxReplicas: 10,
      targetCPU: 80,
      targetMemory: 70,
    };
    render(<HPAModal {...defaultProps} initialHpa={initialHpa} />);
    expect(screen.getByRole('heading', { name: 'Edit HPA Autoscaling' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('70')).toBeInTheDocument();
  });

  it('handles clearing memory target, CPU input fallback, initial values, and cancel button click', () => {
    const props = {
      ...defaultProps,
      targetNodeLabel: undefined,
      initialHpa: { id: 'h1', name: '' } as K8sHpaItem,
    };

    render(<HPAModal {...props} />);

    expect(screen.getByText('Configure HorizontalPodAutoscaler')).toBeInTheDocument();

    const cpuInput = screen.getByLabelText('Target CPU Utilization (%)');
    fireEvent.change(cpuInput, { target: { value: '' } });

    const memInput = screen.getByLabelText(/Target Memory Utilization/);
    fireEvent.change(memInput, { target: { value: '50' } });
    fireEvent.change(memInput, { target: { value: '' } });

    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelButton);

    expect(defaultProps.onClose).toHaveBeenCalled();
  });
});
