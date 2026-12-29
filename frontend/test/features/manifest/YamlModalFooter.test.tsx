import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { YamlModalFooter } from '@/features/manifest/YamlModalFooter';
import '@testing-library/jest-dom';

describe('YamlModalFooter', () => {
  it('renders cleanup and manifest navigation buttons with light-mode styling', () => {
    const { rerender } = render(
      <YamlModalFooter
        stage="cleanup"
        hasRunbook
        isDark={false}
        onClose={vi.fn()}
        onSelectStage={vi.fn()}
      />
    );
    expect(screen.getByTestId('yaml-btn-back')).toHaveClass('border-slate-300');

    rerender(
      <YamlModalFooter
        stage="manifest"
        hasRunbook
        isDark={false}
        onClose={vi.fn()}
        onSelectStage={vi.fn()}
      />
    );
    expect(screen.getByTestId('yaml-btn-back')).toHaveClass('border-slate-300');

    rerender(
      <YamlModalFooter
        stage="deploy"
        hasRunbook
        isDark={false}
        onClose={vi.fn()}
        onSelectStage={vi.fn()}
      />
    );
    expect(screen.getByTestId('yaml-btn-back')).toHaveClass('border-slate-300');
  });
});
