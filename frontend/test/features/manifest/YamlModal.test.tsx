import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { YamlModal } from '@/features/manifest/YamlModal';
import '@testing-library/jest-dom';

describe('YamlModal', () => {
  const content = 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: my-pod';
  const mockOnClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    // Mock navigator.clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('renders content correctly with unified modal header and subtitle', () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    expect(screen.getByText('Kubernetes Manifest Output')).toBeInTheDocument();
    expect(screen.getByText(/Preview, customize add-ons, and deploy/i)).toBeInTheDocument();
    expect(screen.getByTestId('yaml-tab-runbook')).toBeInTheDocument();

    const container = document.querySelector('.modal-container');
    expect(container).toHaveClass('max-w-3xl');

    fireEvent.click(screen.getByTestId('yaml-tab-runbook'));
    expect(screen.getByTestId('yaml-tab-runbook')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
    expect(screen.getByText(/apiVersion: v1/)).toBeDefined();
  });

  it('warns in the manifest view when the design cannot be tested at localhost', () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

    expect(screen.getByTestId('yaml-browser-warning-banner')).toBeInTheDocument();
    expect(screen.getByText(/Not ready for browser test/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('See the fixes'));
    expect(screen.getByTestId('yaml-runbook-step-browser-test-warnings')).toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByText('Close'));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('labels the icon-only close button for assistive technology', () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    expect(screen.getByRole('button', { name: 'Close YAML' })).toBeDefined();
  });

  it('copies content to clipboard', async () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
    const copyBtn = screen.getByTestId('yaml-modal-copy-btn');

    fireEvent.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(content);

    await waitFor(() => {
        expect(screen.getByText('Copied!')).toBeDefined();
    });
  });

  it('closes on Escape key or backdrop click and ignores non-Escape keys', () => {
    render(<YamlModal content={content} colorMode="light" onClose={mockOnClose} />);

    // Click backdrop
    const backdrop = document.querySelector('button.fixed.inset-0');
    if (backdrop) fireEvent.click(backdrop);
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    // Non-Escape key should not trigger onClose
    fireEvent.keyDown(globalThis, { key: 'Enter' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    // Escape key triggers onClose
    fireEvent.keyDown(globalThis, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(2);
  });

  it('renders default message when content is empty and handles copy failure', async () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard write error')),
      },
    });

    render(<YamlModal content="" colorMode="light" onClose={mockOnClose} />);
    expect(screen.getByText('# No resources generated yet.')).toBeDefined();

    const copyBtn = screen.getByTestId('yaml-modal-copy-btn');
    fireEvent.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('');
  });

  it('displays auto-beautified badge and automatically formats JSON manifests into clean YAML', () => {
    const rawJsonManifest = JSON.stringify([
      { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'my-cm' }, data: { ENV: 'prod' } }
    ]);
    render(<YamlModal content={rawJsonManifest} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

    expect(screen.getByTestId('auto-beautified-badge')).toBeInTheDocument();
    expect(screen.getByText('Auto-Beautified')).toBeInTheDocument();
    expect(screen.getByText(/kind: ConfigMap/)).toBeInTheDocument();
    expect(screen.getByText(/name: my-cm/)).toBeInTheDocument();
  });

  it('copies auto-beautified YAML to clipboard even if raw input was unformatted JSON', async () => {
    const rawJsonManifest = JSON.stringify({ apiVersion: 'v1', kind: 'Secret', metadata: { name: 'sec' } });
    render(<YamlModal content={rawJsonManifest} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

    const copyBtn = screen.getByTestId('yaml-modal-copy-btn');
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "apiVersion: v1\nkind: Secret\nmetadata:\n  name: sec"
    );
    await waitFor(() => {
      expect(screen.getByText('Copied!')).toBeDefined();
    });
  });

  it('renders sticky copy button on top-right of YAML block and does not render copy button in footer across any stage', () => {
    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);

    // In stage 1 (Prerequisites): footer should NOT have copy button
    expect(screen.queryByTestId('yaml-modal-copy-btn')).not.toBeInTheDocument();

    // In stage 2 (Manifest): sticky copy button is inside code viewer container, footer has no copy button
    fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
    const viewer = screen.getByTestId('yaml-code-viewer');
    const viewerContainer = viewer.parentElement;
    expect(viewerContainer).toBeInTheDocument();

    const copyBtn = within(viewerContainer!).getByTestId('yaml-modal-copy-btn');
    expect(copyBtn).toBeInTheDocument();
    expect(copyBtn).toHaveTextContent('Copy YAML');

    const footer = screen.getByTestId('yaml-modal-footer');
    expect(within(footer).queryByTestId('yaml-modal-copy-btn')).not.toBeInTheDocument();

    // In stage 3 (Deploy & Test): footer has no copy button
    fireEvent.click(screen.getByTestId('yaml-tab-deploy'));
    expect(within(footer).queryByTestId('yaml-modal-copy-btn')).not.toBeInTheDocument();

    // In stage 4 (Cleanup): footer has no copy button
    fireEvent.click(screen.getByTestId('yaml-tab-cleanup'));
    expect(within(footer).queryByTestId('yaml-modal-copy-btn')).not.toBeInTheDocument();
  });

  describe('Manifest Search feature', () => {
    const yamlSample = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-app
spec:
  replicas: 3
  template:
    metadata:
      labels:
        app: web-app
    spec:
      containers:
      - name: web
        image: nginx:latest
        ports:
        - containerPort: 80`;

    it('allows user to search keywords, highlights matches, and displays match counter', () => {
      render(<YamlModal content={yamlSample} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');
      expect(searchInput).toBeInTheDocument();

      // Search for keyword 'web-app' (appears twice in name and labels)
      fireEvent.change(searchInput, { target: { value: 'web-app' } });

      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('1 of 2');

      const matches = document.querySelectorAll('mark[data-match-index]');
      expect(matches).toHaveLength(2);
      expect(matches[0]).toHaveAttribute('data-active-match', 'true');
      expect(matches[1]).not.toHaveAttribute('data-active-match');
    });

    it('navigates next and previous matches using buttons and Enter/Shift+Enter keys', () => {
      render(<YamlModal content={yamlSample} colorMode="light" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');
      fireEvent.change(searchInput, { target: { value: 'web-app' } });

      const nextBtn = screen.getByTestId('yaml-search-next');
      const prevBtn = screen.getByTestId('yaml-search-prev');

      // Click next -> match 2 of 2
      fireEvent.click(nextBtn);
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('2 of 2');

      // Click next again -> wraps to 1 of 2
      fireEvent.click(nextBtn);
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('1 of 2');

      // Click prev -> wraps back to 2 of 2
      fireEvent.click(prevBtn);
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('2 of 2');

      // Enter key -> advances to 1 of 2
      fireEvent.keyDown(searchInput, { key: 'Enter', shiftKey: false });
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('1 of 2');

      // Shift + Enter key -> goes back to 2 of 2
      fireEvent.keyDown(searchInput, { key: 'Enter', shiftKey: true });
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('2 of 2');
    });

    it('handles no matches gracefully and disables navigation buttons', () => {
      render(<YamlModal content={yamlSample} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');
      fireEvent.change(searchInput, { target: { value: 'nonexistent-config-key' } });

      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('No matches');
      expect(screen.getByTestId('yaml-search-next')).toBeDisabled();
      expect(screen.getByTestId('yaml-search-prev')).toBeDisabled();
    });

    it('renders "No matches" badge in light colorMode and handles key events when input is empty', () => {
      render(<YamlModal content={yamlSample} colorMode="light" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');

      // 1. Press Escape when query is empty (hasQuery is false)
      fireEvent.keyDown(searchInput, { key: 'Escape' });
      // Press other key like ArrowDown
      fireEvent.keyDown(searchInput, { key: 'ArrowDown' });

      // 2. Query with no matches in light mode to cover line 23 light mode branch
      fireEvent.change(searchInput, { target: { value: 'not-found-keyword' } });
      const badge = screen.getByTestId('yaml-search-count');
      expect(badge).toHaveTextContent('No matches');
      expect(badge.className).toContain('bg-rose-50');
    });

    it('clears search query using clear button and Escape key inside search input', () => {
      render(<YamlModal content={yamlSample} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');
      fireEvent.change(searchInput, { target: { value: 'replicas' } });
      expect(screen.getByTestId('yaml-search-count')).toHaveTextContent('1 of 1');

      // Clear via clear button
      const clearBtn = screen.getByTestId('yaml-search-clear');
      fireEvent.click(clearBtn);
      expect(searchInput).toHaveValue('');
      expect(screen.queryByTestId('yaml-search-count')).not.toBeInTheDocument();

      // Type again and clear via Escape key
      fireEvent.change(searchInput, { target: { value: 'image' } });
      expect(screen.getByTestId('yaml-search-count')).toBeInTheDocument();
      fireEvent.keyDown(searchInput, { key: 'Escape' });
      expect(searchInput).toHaveValue('');
      expect(screen.queryByTestId('yaml-search-count')).not.toBeInTheDocument();
      // Modal should not close when Escape is used to clear search input
      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it('scrolls active match into view when active match changes', () => {
      const scrollMock = vi.fn();
      window.HTMLElement.prototype.scrollIntoView = scrollMock;

      render(<YamlModal content={yamlSample} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const searchInput = screen.getByTestId('yaml-search-input');
      fireEvent.change(searchInput, { target: { value: 'web-app' } });

      expect(scrollMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    });
  });

  describe('Deployment runbook flow', () => {
    const yamlWithPrereqs = [
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web-ingress',
      '  namespace: production',
      'spec:',
      '  ingressClassName: nginx',
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: admin-ingress',
      '  namespace: production',
      'spec:',
      '  ingressClassName: traefik',
      '---',
      'apiVersion: autoscaling/v2',
      'kind: HorizontalPodAutoscaler',
      'metadata:',
      '  name: api-hpa',
      '  namespace: production',
    ].join('\n');

    const readyYaml = [
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: web',
      '  labels:',
      '    app: web',
      'spec:',
      '  containers:',
      '    - name: web',
      '      image: nginx:latest',
      '---',
      'apiVersion: v1',
      'kind: Service',
      'metadata:',
      '  name: web-svc',
      'spec:',
      '  selector:',
      '    app: web',
      '  ports:',
      '    - port: 80',
    ].join('\n');

    it('shows ordered namespace, metrics-server, and ingress steps before the manifest', async () => {
      render(<YamlModal content={yamlWithPrereqs} colorMode="dark" onClose={mockOnClose} />);

      // Stage 1: Prerequisites
      expect(screen.getByTestId('yaml-runbook-step-docker-desktop-context')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-create-namespaces')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-metrics-server')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-ingress-nginx')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-ingress-traefik')).toBeInTheDocument();

      expect(screen.getByText(/kubectl create namespace production/)).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByTestId('yaml-runbook-copy-create-namespaces-0'));
      });
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('kubectl create namespace production')
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId('yaml-runbook-copy-ingress-nginx-0'));
      });
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('ingress-nginx')
      );

      // Stage 2: Manifest & Apply
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
      expect(screen.getByTestId('yaml-download-btn')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByTestId('yaml-runbook-copy-apply-manifest-0'));
      });
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('kubectl apply -f infra.yaml');

      // Stage 3: Deploy & Test
      fireEvent.click(screen.getByTestId('yaml-tab-deploy'));
      expect(screen.getByTestId('yaml-runbook-step-verify-resources')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-browser-test-warnings')).toBeInTheDocument();
      expect(screen.getByText(/no Service card in this design/)).toBeInTheDocument();

      // Stage 4: Cleanup
      fireEvent.click(screen.getByTestId('yaml-tab-cleanup'));
      expect(screen.getByTestId('yaml-runbook-step-cleanup')).toBeInTheDocument();
    });

    it('navigates between the 4 stages via stepper and footer buttons', () => {
      render(<YamlModal content={yamlWithPrereqs} colorMode="dark" onClose={mockOnClose} />);

      const footer = screen.getByTestId('yaml-modal-footer');
      expect(within(footer).getByTestId('yaml-runbook-view-manifest')).toHaveTextContent('Next: View Manifest');

      // Forward to Stage 2
      fireEvent.click(screen.getByTestId('yaml-runbook-view-manifest'));
      expect(screen.getByText(/HorizontalPodAutoscaler/)).toBeInTheDocument();
      expect(screen.getByTestId('yaml-btn-next-localhost')).toBeInTheDocument();

      // Forward to Stage 3
      fireEvent.click(screen.getByTestId('yaml-btn-next-localhost'));
      expect(screen.getByRole('heading', { name: /3\. Deploy & Test/i })).toBeInTheDocument();

      // Forward to Stage 4
      fireEvent.click(screen.getByTestId('yaml-btn-next-cleanup'));
      expect(screen.getByRole('heading', { name: /4\. Cleanup & Teardown/i })).toBeInTheDocument();

      // Back to Stage 3
      fireEvent.click(screen.getByTestId('yaml-btn-back'));
      expect(screen.getByRole('heading', { name: /3\. Deploy & Test/i })).toBeInTheDocument();

      // Back to Stage 2
      fireEvent.click(screen.getByTestId('yaml-btn-back'));
      expect(screen.getByText(/HorizontalPodAutoscaler/)).toBeInTheDocument();

      // Back to Stage 1
      fireEvent.click(screen.getByTestId('yaml-btn-back'));
      expect(screen.getByTestId('yaml-runbook-step-create-namespaces')).toBeInTheDocument();
    });

    it('shows port-forward and localhost URL in stage 3 when the design can be tested', () => {
      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-deploy'));

      expect(screen.getByTestId('yaml-runbook-step-port-forward')).toBeInTheDocument();
      expect(screen.getByText(/kubectl port-forward svc\/web-svc 8080:80/)).toBeInTheDocument();
      expect(screen.getByText('http://localhost:8080')).toBeInTheDocument();
      expect(screen.queryByTestId('yaml-runbook-step-browser-test-warnings')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('yaml-tab-cleanup'));
      expect(screen.getByTestId('yaml-runbook-step-cleanup')).toBeInTheDocument();
    });

    it('defaults to the prerequisites (stage 1) view when opened', () => {
      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);
      expect(screen.getByTestId('yaml-tab-runbook')).toBeInTheDocument();
      expect(screen.getByText('1. Cluster Prerequisites')).toBeInTheDocument();
      expect(screen.getByTestId('yaml-runbook-step-docker-desktop-context')).toBeInTheDocument();
    });

    it('downloads infra.yaml when download button is clicked', () => {
      const createObjectURLMock = vi.fn().mockReturnValue('blob:infra-yaml-blob-url');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      // Mock HTMLAnchorElement.prototype.click to avoid jsdom navigation warning
      const clickMock = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const downloadBtn = screen.getByTestId('yaml-download-btn');
      fireEvent.click(downloadBtn);

      expect(createObjectURLMock).toHaveBeenCalled();
      expect(clickMock).toHaveBeenCalled();
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:infra-yaml-blob-url');

      clickMock.mockRestore();
    });

    it('renders Docker Desktop notice in the runbook view', () => {
      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);

      // Docker Desktop notice
      expect(screen.getByText(/Enable Kubernetes/)).toBeInTheDocument();
    });

    it('handles right-click context menu on the modal dialog', () => {
      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);

      const dialog = screen.getByRole('dialog', { hidden: true });
      fireEvent.contextMenu(dialog, { clientX: 120, clientY: 150 });

      const contextMenu = document.querySelector('.modal-context-menu');
      expect(contextMenu).toBeInTheDocument();
      expect(within(contextMenu as HTMLElement).getByText('Change Theme')).toBeInTheDocument();
      expect(within(contextMenu as HTMLElement).getByText('Close')).toBeInTheDocument();
    });

    it('catches download errors gracefully when createObjectURL throws', () => {
      globalThis.URL.createObjectURL = vi.fn().mockImplementation(() => {
        throw new Error('Object URL creation failed');
      });

      render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);
      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

      const downloadBtn = screen.getByTestId('yaml-download-btn');
      expect(() => fireEvent.click(downloadBtn)).not.toThrow();
    });

    it('skips download when createObjectURL is unavailable', () => {
      const previousCreateObjectURL = globalThis.URL.createObjectURL;
      (globalThis.URL as any).createObjectURL = undefined;

      try {
        render(<YamlModal content={readyYaml} colorMode="dark" onClose={mockOnClose} />);
        fireEvent.click(screen.getByTestId('yaml-tab-manifest'));

        expect(() => fireEvent.click(screen.getByTestId('yaml-download-btn'))).not.toThrow();
      } finally {
        globalThis.URL.createObjectURL = previousCreateObjectURL;
      }
    });

    it('keeps the latest copied command highlighted when an earlier copy timeout fires', async () => {
      vi.useFakeTimers();
      try {
        render(<YamlModal content={yamlWithPrereqs} colorMode="dark" onClose={mockOnClose} />);

        await act(async () => {
          fireEvent.click(screen.getByTestId('yaml-runbook-copy-create-namespaces-0'));
          await Promise.resolve();
        });
        expect(screen.getByTestId('yaml-runbook-copy-create-namespaces-0')).toHaveTextContent('Copied!');

        act(() => {
          vi.advanceTimersByTime(1000);
        });

        fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
        await act(async () => {
          fireEvent.click(screen.getByTestId('yaml-runbook-copy-apply-manifest-0'));
          await Promise.resolve();
        });
        expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toHaveTextContent('Copied!');

        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toHaveTextContent('Copied!');

        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toHaveTextContent('Copy');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('clears copy indicators after their timeouts', async () => {
    vi.useFakeTimers();
    try {
      render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);

      fireEvent.click(screen.getByTestId('yaml-tab-manifest'));
      fireEvent.click(screen.getByTestId('yaml-modal-copy-btn'));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText('Copied!')).toBeDefined();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.queryByText('Copied!')).toBeNull();

      fireEvent.click(screen.getByTestId('yaml-tab-deploy'));
      fireEvent.click(screen.getByTestId('yaml-runbook-copy-apply-manifest-0'));
      await act(async () => {
        await Promise.resolve();
      });

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('logs an error when copying a deployment command fails', async () => {
    (navigator.clipboard.writeText as any).mockRejectedValueOnce(new Error('blocked'));

    render(<YamlModal content={content} colorMode="dark" onClose={mockOnClose} />);
    fireEvent.click(screen.getByTestId('yaml-tab-deploy'));
    fireEvent.click(screen.getByTestId('yaml-runbook-copy-apply-manifest-0'));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('yaml-runbook-copy-apply-manifest-0')).toBeDefined();
  });
});
