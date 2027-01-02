import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DataResourceConfig } from '@/features/config/DataResourceConfig';
import { useFlowStore } from '@/store';

describe('DataResourceConfig', () => {
  const performUpdate = vi.fn();
  const toggleVisibility = vi.fn();
  const toggleYaml = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark' });
  });

  it('renders correctly for ConfigMap', () => {
    const selectedNode = {
      id: 'cm1',
      type: 'ConfigMap',
      data: {
        label: 'My CM',
        configData: [{ id: '1', key: 'K1', value: 'V1' }],
        displaySettings: { data: true },
        yamlSettings: { data: false }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('Data (Key-Value)')).toBeDefined();
    expect(screen.getByDisplayValue('K1')).toBeDefined();
    expect(screen.getByDisplayValue('V1')).toBeDefined();
  });

  it('handles undefined configData fallback in selectedNode.data', () => {
    const selectedNodeWithoutConfigData = {
      id: 'cm2',
      type: 'ConfigMap',
      data: {
        label: 'My CM Empty',
        // configData is omitted to trigger configData = data.configData || []
        displaySettings: { data: true }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNodeWithoutConfigData}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('No configuration data yet')).toBeDefined();
  });

  it('renders correctly for Secret with empty configData fallback text', () => {
    const selectedNode = {
      id: 's1',
      type: 'Secret',
      data: {
        label: 'My Secret',
        // configData is omitted
        displaySettings: { data: true }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByText('Secrets (Key-Value)')).toBeDefined();
    expect(screen.getByText('No secret data yet')).toBeDefined();
  });

  it('reads secretData and writes canonical secretData patches for standalone Secret nodes', () => {
    const selectedNode = {
      id: 's2',
      type: 'Secret',
      data: {
        label: 'My TLS Secret',
        secretData: [{ key: 'DB_PASS', value: 'a' }],
        configData: [{ key: 'LEGACY_KEY', value: 'b' }],
        displaySettings: { data: true },
        yamlSettings: { data: true }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByDisplayValue('DB_PASS')).toBeDefined();
    expect(screen.queryByDisplayValue('LEGACY_KEY')).toBeNull();

    fireEvent.click(screen.getByText('Add Item'));
    const patch = performUpdate.mock.calls[0][0];
    expect(patch.secretData).toHaveLength(2);
    expect(patch.secretData[0]).toEqual(expect.objectContaining({ key: 'DB_PASS', value: 'a' }));
    expect(patch.configData).toBeUndefined();
  });

  it('writes legacy configData edits into canonical secretData for Secret nodes', () => {
    const selectedNode = {
      id: 's3',
      type: 'Secret',
      data: {
        label: 'Legacy Secret',
        configData: [{ id: '1', key: 'OLD_KEY', value: 'old' }],
        displaySettings: { data: true },
        yamlSettings: { data: true }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByDisplayValue('OLD_KEY')).toBeDefined();
    fireEvent.change(screen.getByDisplayValue('OLD_KEY'), { target: { value: 'NEW_KEY' } });

    const patch = performUpdate.mock.calls[0][0];
    expect(patch.secretData).toEqual([
      expect.objectContaining({ key: 'NEW_KEY', value: 'old' }),
    ]);
    expect(patch.configData).toBeUndefined();
  });

  it('shows sanitized keys and saves sanitized key edits', () => {
    const selectedNode = {
      id: 'cm-key',
      type: 'ConfigMap',
      data: {
        label: 'Sanitized CM',
        configData: [{ key: 'my key!!', value: 'v' }],
        displaySettings: { data: true },
        yamlSettings: { data: true }
      }
    };

    render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    expect(screen.getByDisplayValue('my_key_')).toBeDefined();
    fireEvent.change(screen.getByDisplayValue('my_key_'), { target: { value: 'new key!' } });

    expect(performUpdate).toHaveBeenCalledWith({
      configData: [expect.objectContaining({ key: 'new_key_', value: 'v' })]
    });
  });

  it('handles adding new items and toggles, triggering onToggle and onYamlToggle callbacks on lines 54 and 56', () => {
    const selectedNode = {
      id: 'cm1',
      type: 'ConfigMap',
      data: {
        label: 'My CM',
        configData: [],
        displaySettings: { data: true },
        yamlSettings: { data: true }
      }
    };

    const { container } = render(
      <DataResourceConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const addBtn = screen.getByText('Add Item');
    fireEvent.click(addBtn);

    expect(performUpdate).toHaveBeenCalledWith(expect.objectContaining({
      configData: [expect.objectContaining({ key: '', value: '' })]
    }));

    // Render with configData having items so YamlToggle is enabled
    const activeSelectedNode = {
      ...selectedNode,
      data: {
        ...selectedNode.data,
        configData: [{ id: '1', key: 'K1', value: 'V1' }],
      }
    };

    const { container: containerActive } = render(
      <DataResourceConfig
        selectedNode={activeSelectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
        toggleYaml={toggleYaml}
      />
    );

    const eyeBtn = containerActive.querySelector('button[title*="Show/Hide"]') || containerActive.querySelectorAll('button')[0];
    const yamlBtn = containerActive.querySelector('button[title*="YAML"]') || containerActive.querySelectorAll('button')[1];

    if (eyeBtn) fireEvent.click(eyeBtn);
    if (yamlBtn) fireEvent.click(yamlBtn);

    expect(toggleVisibility).toHaveBeenCalledWith('data');
    expect(toggleYaml).toHaveBeenCalledWith('data');
  });
});
