import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { YamlRunbook } from '@/features/manifest/YamlRunbook';
import type { YamlRunbookStep } from '@/features/manifest/yamlRunbookModel';

const makeStep = (overrides: Partial<YamlRunbookStep> = {}): YamlRunbookStep => ({
  id: 'step-1',
  title: 'Step title',
  description: 'Step description',
  commands: [{ command: 'kubectl apply -f app.yaml' }],
  stage: 'deploy',
  ...overrides,
});

describe('YamlRunbook', () => {
  it('renders defaults and optional commands, notes, and urls in dark mode', () => {
    const step = makeStep({ requiresSetup: true, notes: ['A note'], urls: ['http://localhost:8080'] });

    render(
      <YamlRunbook
        steps={[step]}
        colorMode="dark"
        copiedCommandId={null}
        onCopyCommand={vi.fn()}
      />
    );

    // No title/description passed -> defaults are used.
    expect(screen.getByText('Deployment Runbook')).toBeInTheDocument();
    expect(screen.getByText(/Follow these steps in order/)).toBeInTheDocument();
    // requiresSetup -> "Before Apply" badge, even for a non docker step.
    expect(screen.getByText('Before Apply')).toBeInTheDocument();
    expect(screen.getByText('A note')).toBeInTheDocument();
    expect(screen.getByText('http://localhost:8080')).toBeInTheDocument();
    // Not copied -> Copy label.
    expect(screen.getByText('Copy')).toBeInTheDocument();
  });

  it('renders warning steps in light mode, marks copied commands, and uses the docker id badge', () => {
    const onCopyCommand = vi.fn();
    const step = makeStep({
      id: 'docker-desktop-context',
      tone: 'warning',
      stage: 'prerequisites',
      commands: [{ command: 'kubectl config use-context docker-desktop' }],
    });

    render(
      <YamlRunbook
        steps={[step]}
        colorMode="light"
        copiedCommandId="docker-desktop-context-0"
        onCopyCommand={onCopyCommand}
        title="Custom title"
        description="Custom description"
      />
    );

    // Custom heading overrides the defaults.
    expect(screen.getByText('Custom title')).toBeInTheDocument();
    expect(screen.getByText('Custom description')).toBeInTheDocument();
    // docker-desktop-context id triggers the "Before Apply" badge without requiresSetup.
    expect(screen.getByText('Before Apply')).toBeInTheDocument();
    // Copied command shows the "Copied!" label.
    expect(screen.getByText('Copied!')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('yaml-runbook-copy-docker-desktop-context-0'));
    expect(onCopyCommand).toHaveBeenCalledWith(
      'docker-desktop-context-0',
      'kubectl config use-context docker-desktop'
    );
  });

  it('renders warning steps in dark mode and skips commands, notes, and urls when empty', () => {
    const step = makeStep({
      id: 'warning-step',
      tone: 'warning',
      commands: [],
      notes: undefined,
      urls: undefined,
      requiresSetup: false,
    });

    render(
      <YamlRunbook steps={[step]} colorMode="dark" copiedCommandId={null} onCopyCommand={vi.fn()} />
    );

    expect(screen.getByText('Step title')).toBeInTheDocument();
    // No command list rendered.
    expect(screen.queryByTestId('yaml-runbook-copy-warning-step-0')).toBeNull();
    // Badge is not rendered for a non-docker step without requiresSetup.
    expect(screen.queryByText('Before Apply')).toBeNull();
  });

  it('renders alternative steps and requirement lists in dark and light modes', () => {
    const alternativeDark = makeStep({
      id: 'alternative-dark',
      alternative: true,
      requirements: ['Enable feature flag'],
      tone: 'info',
    });
    const alternativeLight = makeStep({
      id: 'alternative-light',
      alternative: true,
      requirements: ['Install kubectl'],
      tone: 'info',
    });

    const { rerender } = render(
      <YamlRunbook
        steps={[alternativeDark]}
        colorMode="dark"
        copiedCommandId={null}
        onCopyCommand={vi.fn()}
      />
    );

    expect(screen.getByText('Alternative')).toBeInTheDocument();
    expect(screen.getByText('Enable feature flag')).toBeInTheDocument();
    expect(screen.getByText('Before you start')).toBeInTheDocument();

    rerender(
      <YamlRunbook
        steps={[alternativeLight]}
        colorMode="dark"
        copiedCommandId={null}
        onCopyCommand={vi.fn()}
      />
    );

    rerender(
      <YamlRunbook
        steps={[alternativeLight]}
        colorMode="light"
        copiedCommandId={null}
        onCopyCommand={vi.fn()}
      />
    );

    expect(screen.getByText('Install kubectl')).toBeInTheDocument();
    expect(screen.getByText('Alternative')).toBeInTheDocument();
  });

  it('skips requirements when the list is empty', () => {
    const step = makeStep({ id: 'empty-requirements', requirements: [] });

    render(
      <YamlRunbook steps={[step]} colorMode="dark" copiedCommandId={null} onCopyCommand={vi.fn()} />
    );

    expect(screen.queryByText('Before you start')).toBeNull();
  });

  it('renders notes and urls for a normal step in light mode', () => {
    const step = makeStep({ notes: ['Light note'], urls: ['http://localhost:3000'] });

    render(
      <YamlRunbook steps={[step]} colorMode="light" copiedCommandId={null} onCopyCommand={vi.fn()} />
    );

    expect(screen.getByTestId('yaml-runbook-step-step-1')).toBeInTheDocument();
    expect(screen.getByText('Light note')).toBeInTheDocument();
    expect(screen.getByText('http://localhost:3000')).toBeInTheDocument();
  });
});
