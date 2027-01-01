import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SecretNode } from '@/features/nodes/Secret';
import { useFlowStore } from '@/store';
import { ReactFlowProvider } from '@xyflow/react';

// Mock BaseNode
vi.mock('@/features/nodes/BaseNode', () => ({
  BaseNode: ({ children, title }: any) => (
    <div data-testid="base-node">
      <span>{title}</span>
      {children}
    </div>
  )
}));

describe('SecretNode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ colorMode: 'dark' });
  });

  it('renders correctly with default data', () => {
    const props = {
      id: 's1',
      type: 'Secret',
      data: { label: 'My Secret' }
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('Secret')).toBeDefined();
  });

  it('renders correctly with config data', () => {
    const props = {
      id: 's1',
      type: 'Secret',
      data: {
        label: 'My Secret',
        configData: [{ key: 'k1', value: 'v1' }, { key: 'k2', value: 'v2' }]
      }
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/Secrets \(2\)/)).toBeDefined();
    expect(screen.getByText('k1:')).toBeDefined();
    expect(screen.getByText('k2:')).toBeDefined();
  });

  it('handles more than 3 items', () => {
    const props = {
      id: 's1',
      type: 'Secret',
      data: {
        label: 'My Secret',
        configData: [
            { key: 'k1', value: 'v1' },
            { key: 'k2', value: 'v2' },
            { key: 'k3', value: 'v3' },
            { key: 'k4', value: 'v4' }
        ]
      }
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('+ 1 more...')).toBeDefined();
  });

  it('renders more than 3 items text styling in light colorMode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const props = {
      id: 's-light',
      type: 'Secret',
      data: {
        label: 'My Secret Light',
        configData: [
          { key: 'k1', value: 'v1' },
          { key: 'k2', value: 'v2' },
          { key: 'k3', value: 'v3' },
          { key: 'k4', value: 'v4' },
        ],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    const moreText = screen.getByText('+ 1 more...');
    expect(moreText).toBeDefined();
    expect(moreText.className).toContain('text-slate-400');
  });

  it('respects displaySettings', () => {
    const props = {
      id: 's1',
      type: 'Secret',
      data: {
        label: 'My Secret',
        configData: [{ key: 'k1', value: 'v1' }],
        displaySettings: {
            data: false
        }
      }
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.queryByText(/Secrets/)).toBeNull();
  });

  it('renders correctly with secretData in light mode', () => {
    useFlowStore.setState({ colorMode: 'light' });
    const props = {
      id: 's1',
      type: 'Secret',
      data: {
        label: 'My Secret',
        secretData: [{ key: 'API_KEY', value: 'secret-val' }]
      }
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText(/Secrets \(1\)/)).toBeDefined();
    expect(screen.getByText('API_KEY:')).toBeDefined();
    expect(screen.getByText('secret-val')).toBeDefined();
  });

  it('masks values when showSecretValues is disabled and marks configData fallback', () => {
    useFlowStore.setState({ colorMode: 'dark', showSecretValues: false });
    const props = {
      id: 's-mask',
      type: 'Secret',
      data: {
        label: 'Masked Secret',
        configData: [{ key: 'TOKEN', value: 'super-secret' }],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.getByText('••••••')).toBeDefined();
    expect(screen.queryByText('super-secret')).toBeNull();
    expect(screen.getByTestId('secret-legacy-source')).toBeDefined();

    useFlowStore.setState({ showSecretValues: true });
  });

  it('does not show the legacy source badge for native secretData', () => {
    useFlowStore.setState({ colorMode: 'dark', showSecretValues: true });
    const props = {
      id: 's-native',
      type: 'Secret',
      data: {
        label: 'Native Secret',
        secretData: [{ key: 'API_KEY', value: 'secret-val' }],
      },
    } as any;

    render(
      <ReactFlowProvider>
        <SecretNode {...props} />
      </ReactFlowProvider>
    );

    expect(screen.queryByTestId('secret-legacy-source')).toBeNull();
  });
});
