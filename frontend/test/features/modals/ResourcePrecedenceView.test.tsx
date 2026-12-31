import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { ResourcePrecedenceView } from '@/features/modals/ResourcePrecedenceView';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { useFlowStore } from '@/store/useFlowStore';

describe('ResourcePrecedenceView (Secret)', () => {
  const mockOnEditItem = vi.fn();
  const mockOnDeleteItem = vi.fn();
  const mockOnAddNew = vi.fn();

  const mockSecretItems: OverviewItem[] = [
    {
      id: 'sec-1',
      name: 'auth-base',
      rawItem: {
        id: 'sec-1',
        name: 'auth-base',
        secretData: [
          { key: 'TOKEN', value: 'token-base' },
          { key: 'USER', value: 'admin' },
        ],
      },
      ownerNode: { id: 'pod-auth', label: 'auth-pod', type: 'Pod' },
      profileName: 'prod-session',
    },
    {
      id: 'sec-2',
      name: 'auth-override',
      rawItem: {
        id: 'sec-2',
        name: 'auth-override',
        secretData: [{ key: 'TOKEN', value: 'token-override' }],
      },
      ownerNode: { id: 'pod-auth', label: 'auth-pod', type: 'Pod' },
      profileName: 'prod-session',
    },
    {
      id: 'sec-3',
      name: 'standalone-sec',
      rawItem: {
        id: 'sec-3',
        name: 'standalone-sec',
        secretData: [{ key: 'API_KEY', value: 'secret-key' }],
      },
      ownerNode: { id: 'cluster-storage', label: 'Cluster Storage', type: 'Node' },
      profileName: 'prod-session',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      savedSecrets: [],
      updateNodeData: vi.fn(),
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });
  });

  it('renders Secret precedence view with Rose theme and component cards', () => {
    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        accentColor="rose"
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(screen.getByTestId('secret-precedence-view')).toBeInTheDocument();
    expect(screen.getByTestId('component-title-pod-auth')).toHaveTextContent('auth-pod');
    expect(screen.getByTestId('component-title-unattached')).toHaveTextContent('(No Component)');

    // Overridden keys and active keys for Secret
    expect(screen.getByTestId('sec-key-TOKEN-overridden')).toBeInTheDocument();
    expect(screen.getByTestId('sec-val-TOKEN-overridden')).toBeInTheDocument();
    expect(screen.getByTestId('sec-key-TOKEN-active')).toBeInTheDocument();
    expect(screen.getByTestId('sec-key-USER-active')).toBeInTheDocument();

  });

  it('handles reordering via keyboard navigation on drag handle', () => {
    const mockUpdateNodeData = vi.fn();
    useFlowStore.setState({
      nodes: [
        {
          id: 'pod-auth',
          data: {
            secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem],
          },
        },
      ],
      savedSecrets: [],
      updateNodeData: mockUpdateNodeData,
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={false}
        accentColor="rose"
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    fireEvent.keyDown(firstHandle, { key: 'ArrowDown' });

    expect(mockUpdateNodeData).toHaveBeenCalledWith('pod-auth', {
      secrets: [mockSecretItems[1].rawItem, mockSecretItems[0].rawItem],
    });
  });

  it('renders empty state when filtered items are empty', () => {
    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={[]}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(
      screen.getByText(/No Secrets found in profile "prod-session"/i)
    ).toBeInTheDocument();
  });

  it('filters items using the search input when items count is greater than 2', () => {
    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const searchInput = screen.getByPlaceholderText('Filter Secrets by ID, key, or value...');
    expect(searchInput).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'API_KEY' } });
    expect(screen.getByText('API_KEY')).toBeInTheDocument();
  });

  it('handles HTML5 dragStart, dragOver, dragEnd and drop between items', () => {
    const mockUpdateNodeData = vi.fn();
    useFlowStore.setState({
      nodes: [
        {
          id: 'pod-auth',
          data: {
            secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem],
          },
        },
      ],
      savedSecrets: [],
      updateNodeData: mockUpdateNodeData,
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    const secondRowSpan = screen.getByTestId('sec-id-sec-2');
    const secondRow = secondRowSpan.closest('tr')!;

    const dt = {
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(JSON.stringify({ compId: 'pod-auth', index: 0 })),
      effectAllowed: 'move',
      dropEffect: 'move',
    };

    fireEvent.dragStart(firstHandle, { dataTransfer: dt });
    fireEvent.dragOver(secondRow, { dataTransfer: dt });
    fireEvent.drop(secondRow, { dataTransfer: dt });

    expect(mockUpdateNodeData).toHaveBeenCalled();

    // Trigger dragEnd cleanup
    fireEvent.dragEnd(firstHandle);
  });

  const cmItems: OverviewItem[] = [
    {
      id: 'cm-a',
      name: 'cm-a',
      rawItem: { id: 'cm-a', configData: [{ key: 'K', value: '1' }, { key: 'K', value: '2' }] },
      ownerNode: { id: 'dep-1', label: 'web', type: 'Deployment' },
      profileName: 'p',
    },
    {
      id: 'cm-b',
      name: '',
      rawItem: { id: 'cm-b' },
      ownerNode: { id: 'dep-1', label: 'web', type: 'Deployment' },
      profileName: 'p',
    },
    {
      id: 'cm-c',
      name: 'cm-c',
      rawItem: { id: 'cm-c', configData: [{ key: 'Z', value: '9' }] },
      ownerNode: { id: '', label: '', type: '' },
      profileName: 'p',
    },
    {
      id: 'cm-d',
      name: 'cm-d',
      rawItem: { id: 'cm-d', configData: [{ key: 'Q', value: 'q' }] },
      ownerNode: { id: 'x', label: 'Cluster Storage', type: 'Node' },
      profileName: 'p',
    },
  ];

  it('renders ConfigMap items with teal accent, empty data, and unattached groups', () => {
    render(
      <ResourcePrecedenceView
        resourceType="ConfigMap"
        profileName="p"
        items={cmItems}
        isDark={false}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(screen.getByTestId('configmap-precedence-view')).toBeInTheDocument();
    expect(screen.getByText('(none)')).toBeInTheDocument();
    expect(screen.getByTestId('cm-id-cm-b')).toBeInTheDocument();
    expect(screen.getByTestId('cm-id-cm-a')).toBeInTheDocument();
  });

  it('reorders a ConfigMap group via keyboard and syncs config map stores', () => {
    const mockUpdateNodeData = vi.fn();
    const mockSetSavedConfigMaps = vi.fn();
    useFlowStore.setState({
      nodes: [{ id: 'dep-1', data: { configMaps: [cmItems[0].rawItem, cmItems[1].rawItem] } }],
      updateNodeData: mockUpdateNodeData,
      savedConfigMaps: [],
      setSavedConfigMaps: mockSetSavedConfigMaps,
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="ConfigMap"
        profileName="p"
        items={cmItems.slice(0, 2)}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    fireEvent.keyDown(screen.getByTestId('cm-drag-handle-cm-a'), { key: 'ArrowDown' });
    expect(mockUpdateNodeData).toHaveBeenCalled();
  });

  it('covers keyboard and drag boundary branches', () => {
    const mockUpdateNodeData = vi.fn();
    useFlowStore.setState({
      nodes: [{ id: 'pod-auth', data: { secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem] } }],
      updateNodeData: mockUpdateNodeData,
      savedSecrets: [],
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    // ArrowUp on second moves it up; ArrowUp on first and ArrowDown on last are no-ops.
    fireEvent.keyDown(screen.getByTestId('sec-drag-handle-sec-2'), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByTestId('sec-drag-handle-sec-1'), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByTestId('sec-drag-handle-sec-2'), { key: 'ArrowDown' });

    // Drag over a row of a different group is ignored.
    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    const dt = { setData: vi.fn(), getData: vi.fn().mockReturnValue(''), effectAllowed: 'move', dropEffect: 'none' };
    fireEvent.dragStart(firstHandle, { dataTransfer: dt });
    const unattachedRow = screen.getByTestId('sec-id-sec-3').closest('tr')!;
    fireEvent.dragOver(unattachedRow, { dataTransfer: dt });
    fireEvent.drop(unattachedRow, { dataTransfer: dt });

    // Same-row drag over is a no-op for the drag-over index.
    const secondRow = screen.getByTestId('sec-id-sec-2').closest('tr')!;
    fireEvent.dragOver(secondRow, { dataTransfer: dt });
    fireEvent.dragOver(secondRow, { dataTransfer: dt });

    expect(screen.getByTestId('sec-id-sec-1')).toBeInTheDocument();
  });

  it('ignores repeated dragOver events on the same row', () => {
    useFlowStore.setState({
      nodes: [{ id: 'pod-auth', data: { secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem] } }],
      updateNodeData: vi.fn(),
      savedSecrets: [],
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    const secondRow = screen.getByTestId('sec-id-sec-2').closest('tr')!;
    const dt = { setData: vi.fn(), getData: vi.fn().mockReturnValue(''), effectAllowed: 'move', dropEffect: 'none' };
    fireEvent.dragStart(firstHandle, { dataTransfer: dt });
    fireEvent.dragOver(secondRow, { dataTransfer: dt });
    fireEvent.dragOver(secondRow, { dataTransfer: dt });

    expect(screen.getByTestId('sec-id-sec-2')).toBeInTheDocument();
  });

  it('clears drag state when a drag ends without dropping', () => {
    useFlowStore.setState({
      nodes: [{ id: 'pod-auth', data: { secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem] } }],
      updateNodeData: vi.fn(),
      savedSecrets: [],
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const handle = screen.getByTestId('sec-drag-handle-sec-1');
    const dt = { setData: vi.fn(), getData: vi.fn().mockReturnValue(''), effectAllowed: 'move', dropEffect: 'none' };
    fireEvent.dragStart(handle, { dataTransfer: dt });
    fireEvent.dragEnd(handle);
    expect(screen.getByTestId('sec-id-sec-1')).toBeInTheDocument();
  });

  it('falls back to dragged index when drop payload cannot be parsed', () => {
    const mockUpdateNodeData = vi.fn();
    useFlowStore.setState({
      nodes: [{ id: 'pod-auth', data: { secrets: [mockSecretItems[0].rawItem, mockSecretItems[1].rawItem] } }],
      updateNodeData: mockUpdateNodeData,
      savedSecrets: [],
      setSavedSecrets: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={false}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    const dt = {
      setData: vi.fn(),
      getData: vi.fn(() => { throw new Error('bad payload'); }),
      effectAllowed: 'move',
      dropEffect: 'none',
    };
    fireEvent.dragStart(firstHandle, { dataTransfer: dt });
    const secondRow = screen.getByTestId('sec-id-sec-2').closest('tr')!;
    fireEvent.dragOver(secondRow, { dataTransfer: dt });
    fireEvent.drop(secondRow, { dataTransfer: dt });
    expect(mockUpdateNodeData).toHaveBeenCalled();
  });

  it('ignores drops with mismatched payload fields and shows the filtered empty state', () => {
    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const firstHandle = screen.getByTestId('sec-drag-handle-sec-1');
    const secondRow = screen.getByTestId('sec-id-sec-2').closest('tr')!;
    const mismatch = { setData: vi.fn(), getData: vi.fn().mockReturnValue(JSON.stringify({ compId: 'other', index: 'x' })), effectAllowed: 'move', dropEffect: 'none' };
    fireEvent.dragStart(firstHandle, { dataTransfer: mismatch });
    fireEvent.drop(secondRow, { dataTransfer: mismatch });

    const searchInput = screen.getByPlaceholderText('Filter Secrets by ID, key, or value...');
    fireEvent.change(searchInput, { target: { value: 'zzz-nomatch' } });
    expect(screen.getByText(/No Secrets match your filter/i)).toBeInTheDocument();
  });

  it('replaces the ordered items when the incoming item list changes', () => {
    const { rerender } = render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems.slice(0, 1)}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    rerender(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );
    expect(screen.getByTestId('sec-id-sec-3')).toBeInTheDocument();

    rerender(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="prod-session"
        items={mockSecretItems.map((item) => ({ ...item, name: `${item.name}-v2` }))}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );
    expect(screen.getByTestId('sec-id-sec-1')).toBeInTheDocument();
  });

  it('renders rose empty-data rows with fallback labels and a Node type badge', () => {
    const items: OverviewItem[] = [
      {
        id: 'sec-empty',
        name: '',
        rawItem: { id: 'sec-empty', secretData: [] },
        ownerNode: { id: 'pod-x', label: 'p' },
        profileName: 'p',
      },
    ];

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="p"
        items={items}
        isDark={false}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(screen.getByText('(none)')).toBeInTheDocument();
    expect(screen.getByTestId('sec-id-sec-empty')).toHaveTextContent('sec-empty');
    expect(screen.getByText('Node')).toBeInTheDocument();
  });

  it('shows the light-mode empty state for ConfigMaps', () => {
    render(
      <ResourcePrecedenceView
        resourceType="ConfigMap"
        profileName="p"
        items={[]}
        isDark={false}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(screen.getByText(/No ConfigMaps found/i)).toBeInTheDocument();
  });

  it('reorders the unattached group via keyboard', () => {
    const mockUpdateNodeData = vi.fn();
    useFlowStore.setState({
      nodes: [],
      updateNodeData: mockUpdateNodeData,
      savedConfigMaps: [],
      setSavedConfigMaps: vi.fn(),
      addLog: vi.fn(),
    });

    render(
      <ResourcePrecedenceView
        resourceType="ConfigMap"
        profileName="p"
        items={cmItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    fireEvent.keyDown(screen.getByTestId('cm-drag-handle-cm-d'), { key: 'ArrowUp' });

    const renderedIds = screen.getAllByTestId(/^cm-id-/).map((element) => element.textContent);
    expect(renderedIds.filter((id) => id === 'cm-d')).toHaveLength(1);
    expect(renderedIds.filter((id) => id === 'cm-c')).toHaveLength(1);
    expect(renderedIds.indexOf('cm-d')).toBeLessThan(renderedIds.indexOf('cm-c'));
  });

  it('renders a data row whose item has an empty name', () => {
    const items: OverviewItem[] = [
      {
        id: 'sec-noname',
        name: '',
        rawItem: { id: 'sec-noname', secretData: [{ key: 'K', value: 'v' }] },
        ownerNode: { id: 'pod-n', label: 'n', type: 'Pod' },
        profileName: 'p',
      },
    ];

    render(
      <ResourcePrecedenceView
        resourceType="Secret"
        profileName="p"
        items={items}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    expect(screen.getByTestId('sec-id-sec-noname')).toHaveTextContent('sec-noname');
  });

  it('applies dragging and drag-over styling to an empty row', () => {
    render(
      <ResourcePrecedenceView
        resourceType="ConfigMap"
        profileName="p"
        items={cmItems}
        isDark={true}
        onEditItem={mockOnEditItem}
        onDeleteItem={mockOnDeleteItem}
      />
    );

    const handle = screen.getByTestId('cm-drag-handle-cm-b');
    const dt = { setData: vi.fn(), getData: vi.fn().mockReturnValue(''), effectAllowed: 'move', dropEffect: 'none' };
    fireEvent.dragStart(handle, { dataTransfer: dt });

    const row = screen.getByTestId('cm-id-cm-b').closest('tr')!;
    fireEvent.dragOver(row, { dataTransfer: dt });
    expect(row.className).toContain('opacity-40');
  });
});
