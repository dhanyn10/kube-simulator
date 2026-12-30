import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CanvasControlsSettingsSection } from '@/features/ui/CanvasControlsSettingsSection';

describe('CanvasControlsSettingsSection', () => {
  it('uses the light theme label styles and forwards visibility actions', () => {
    const setCanvasControlVisible = vi.fn();
    const resetCanvasControlsVisibility = vi.fn();

    render(
      <CanvasControlsSettingsSection
        colorMode="light"
        canvasControlVisibility={{}}
        setCanvasControlVisible={setCanvasControlVisible}
        resetCanvasControlsVisibility={resetCanvasControlsVisibility}
      />
    );

    const [firstCheckbox] = screen.getAllByRole('checkbox');
    expect(firstCheckbox.closest('label')?.className).toContain('bg-white');

    fireEvent.click(firstCheckbox);
    expect(setCanvasControlVisible).toHaveBeenCalledWith(
      expect.any(String),
      false
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reset Controls' }));
    expect(resetCanvasControlsVisibility).toHaveBeenCalledTimes(1);
  });
});
