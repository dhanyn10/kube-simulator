import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useFlowStore } from '@/store';
import '@testing-library/jest-dom';

const { deleteResourceLimitLibraryItem, duplicateResourceLimitLibraryItem } = vi.hoisted(() => ({
  deleteResourceLimitLibraryItem: vi.fn(),
  duplicateResourceLimitLibraryItem: vi.fn(),
}));

vi.mock('@/features/workload/resourceLimitItemActions', () => ({
  deleteResourceLimitLibraryItem,
  duplicateResourceLimitLibraryItem,
}));

import { ResourceLimitModal } from '@/features/modals/ResourceLimitModal';

const recordedProfile = {
  id: 'rl-shared',
  name: 'shared-profile',
  cpuRequest: '250m',
  cpuLimit: '500m',
  memoryRequest: '128Mi',
  memoryLimit: '256Mi',
};

describe('ResourceLimitModal', () => {
  const mockOnClose = vi.fn();
  const mockOnSave = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark', nodes: [], currentProject: null, savedResourceLimits: [] });
  });

  it('returns null when isOpen is false', () => {
    const { container } = render(
      <ResourceLimitModal
        isOpen={false}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        onSave={mockOnSave}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders modal in attach mode, handles name input change, cancel, and save buttons', () => {
    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        targetNodeLabel="API Service"
        onSave={mockOnSave}
      />
    );

    expect(screen.getAllByText('Attach Resource Limit')).toHaveLength(2);
    expect(screen.getByText('Target card: API Service')).toBeDefined();

    // Input change
    const nameInput = screen.getByPlaceholderText('e.g. app-resource-limit') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'custom-res-limit' } });
    expect(nameInput.value).toBe('custom-res-limit');

    // Cancel button
    const cancelBtn = screen.getByText('Cancel');
    fireEvent.click(cancelBtn);
    expect(mockOnClose).toHaveBeenCalled();

    // Save button (the button is the second element with text 'Attach Resource Limit')
    const saveBtn = screen.getAllByText('Attach Resource Limit')[1];
    fireEvent.click(saveBtn);
    expect(mockOnSave).toHaveBeenCalled();
  });

  it('renders modal in edit mode with initialResourceLimit and handles selector updates', () => {
    const initialLimit = {
      id: 'rl-100',
      name: 'existing-limit',
      cpuRequest: '500m',
      cpuLimit: '1000m',
      memoryRequest: '256Mi',
      memoryLimit: '512Mi',
    };

    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        initialResourceLimit={initialLimit}
        onSave={mockOnSave}
      />
    );

    expect(screen.getByText('Edit Resource Limit')).toBeDefined();
    expect(screen.getByText('Configure CPU and Memory limits/requests')).toBeDefined();

    const saveBtn = screen.getByText('Update Resource Limit');
    fireEvent.click(saveBtn);
    expect(mockOnSave).toHaveBeenCalledWith({
      id: 'rl-100',
      name: 'existing-limit',
      cpuRequest: '500m',
      cpuLimit: '1000m',
      memoryRequest: '256Mi',
      memoryLimit: '512Mi',
    });
  });

  it('opens the recorded profile list from the add form and reuses a profile', () => {
    useFlowStore.setState({ colorMode: 'dark', savedResourceLimits: [recordedProfile] });
    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        onSave={mockOnSave}
      />
    );

    fireEvent.click(screen.getByTestId('res-limit-header-back-button'));

    expect(screen.getByText('Resource Limit List')).toBeDefined();
    expect(screen.getByText('shared-profile')).toBeDefined();
    expect(screen.getByText('Reuse recorded profiles across canvases')).toBeDefined();

    fireEvent.click(screen.getByTitle('Reuse this recorded profile'));
    expect(mockOnSave).toHaveBeenCalledWith(recordedProfile);
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('renders the recorded profiles as a table with canvas location and target element', () => {
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [{
        id: 'dep-1',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { label: 'api-deployment', resourceLimits: [recordedProfile] },
      }],
      currentProject: { id: 1, name: 'Canvas A' },
      savedResourceLimits: [recordedProfile],
    });

    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        initialViewMode="list"
        onSave={mockOnSave}
      />
    );

    expect(screen.getByText('Profile')).toBeDefined();
    expect(screen.getByText('Canvas Location')).toBeDefined();
    expect(screen.getByText('Target Element')).toBeDefined();
    expect(screen.getByText('Canvas A')).toBeDefined();
    expect(screen.getByText('api-deployment')).toBeDefined();
    expect(screen.getByText('Deployment')).toBeDefined();
  });

  it('edits a recorded profile from the list while keeping its id', () => {
    useFlowStore.setState({ colorMode: 'dark', savedResourceLimits: [recordedProfile] });
    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        onSave={mockOnSave}
      />
    );

    fireEvent.click(screen.getByTestId('res-limit-header-back-button'));
    fireEvent.click(screen.getByTitle('Edit this recorded profile'));

    const nameInput = screen.getByPlaceholderText('e.g. app-resource-limit') as HTMLInputElement;
    expect(nameInput.value).toBe('shared-profile');

    fireEvent.click(screen.getByText('Update Resource Limit'));
    expect(mockOnSave).toHaveBeenCalledWith(expect.objectContaining({
      id: 'rl-shared',
      name: 'shared-profile',
    }));
  });

  it('creates a new profile from the list and duplicates a recorded profile', () => {
    useFlowStore.setState({ colorMode: 'dark', savedResourceLimits: [recordedProfile] });
    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        initialViewMode="list"
        onSave={mockOnSave}
      />
    );

    fireEvent.click(screen.getByTitle('Duplicate profile'));
    expect(duplicateResourceLimitLibraryItem).toHaveBeenCalledWith('rl-shared');

    fireEvent.click(screen.getByText('+ New Resource Limit'));
    expect(screen.getByPlaceholderText('e.g. app-resource-limit')).toBeDefined();
  });

  it('deletes a recorded profile from the integrated list', () => {
    useFlowStore.setState({ colorMode: 'dark', savedResourceLimits: [recordedProfile] });
    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        initialViewMode="list"
        onSave={mockOnSave}
      />
    );

    expect(screen.getByText('shared-profile')).toBeDefined();
    fireEvent.click(screen.getByTitle('Delete from recorded profiles'));
    expect(deleteResourceLimitLibraryItem).toHaveBeenCalledWith('rl-shared', 'shared-profile');
  });

  it('renders in light mode correctly', () => {
    useFlowStore.setState({ colorMode: 'light' });

    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        onSave={mockOnSave}
      />
    );

    expect(screen.getByText('Resource Limit Name')).toBeDefined();
  });

  it('renders validation error callouts and disables Save button when requests exceed limits', () => {
    const invalidLimit = {
      id: 'rl-err',
      name: 'broken-limit',
      cpuRequest: '2000m',
      cpuLimit: '250m',
      memoryRequest: '1024Mi',
      memoryLimit: '128Mi',
    };

    render(
      <ResourceLimitModal
        isOpen={true}
        onClose={mockOnClose}
        targetNodeId="dep-1"
        initialResourceLimit={invalidLimit}
        onSave={mockOnSave}
      />
    );

    expect(screen.getByTestId('cpu-resource-error')).toBeInTheDocument();
    expect(screen.getByTestId('memory-resource-error')).toBeInTheDocument();

    const saveBtn = screen.getByText('Update Resource Limit');
    expect(saveBtn).toBeDisabled();
    expect(saveBtn).toHaveClass('cursor-not-allowed');

    fireEvent.click(saveBtn);
    expect(mockOnSave).not.toHaveBeenCalled();
  });
});
