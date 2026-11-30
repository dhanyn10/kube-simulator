import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CommandOverviewRuler } from '@/components/Terminal/CommandOverviewRuler';

describe('CommandOverviewRuler', () => {
  const decorations = [
    { lineIndex: 2, status: 'success' as const, topPercent: 25 },
    { lineIndex: 7, status: 'failure' as const, topPercent: 80 },
  ];

  it('renders one tick per command with status labels and relative positions', () => {
    render(
      <CommandOverviewRuler
        decorations={decorations}
        onSelect={vi.fn()}
        colorMode="dark"
      />
    );

    expect(screen.getByTestId('command-overview-ruler')).toBeInTheDocument();
    const successTick = screen.getByTestId('command-ruler-2');
    const failureTick = screen.getByTestId('command-ruler-7');

    expect(successTick).toHaveAttribute('title', 'Command succeeded (exit code 0)');
    expect(failureTick).toHaveAttribute('title', 'Command failed (non-zero exit code)');
    expect(successTick).toHaveStyle({ top: '25%' });
    expect(failureTick).toHaveStyle({ top: '80%' });
    expect(successTick).toHaveClass('bg-emerald-500');
    expect(failureTick).toHaveClass('bg-rose-500');
  });

  it('scrolls to the command line when a tick is clicked', () => {
    const onSelect = vi.fn();
    render(
      <CommandOverviewRuler
        decorations={decorations}
        onSelect={onSelect}
        colorMode="light"
      />
    );

    fireEvent.click(screen.getByTestId('command-ruler-7'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(7);
  });
});
