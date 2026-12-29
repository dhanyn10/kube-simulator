import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TerminalCommandInput } from '@/features/terminal/components/TerminalCommandInput';

describe('TerminalCommandInput', () => {
  it('handles null caret selection and zero scrollLeft fallback', () => {
    const onInputChange = vi.fn();
    render(
      <TerminalCommandInput
        commandInput="kubectl get"
        inlineCompletion=" pods"
        isDark={false}
        isAwaitingAdminPassword={false}
        showPopup={false}
        listboxId="terminal-suggestions"
        onInputChange={onInputChange}
        onKeyDown={vi.fn()}
      />
    );

    const input = screen.getByTestId('terminal-cli-input') as HTMLInputElement;
    Object.defineProperty(input, 'selectionStart', { configurable: true, value: null });
    Object.defineProperty(input, 'selectionEnd', { configurable: true, value: null });

    fireEvent.change(input, { target: { value: 'kubectl get pods' } });
    expect(onInputChange).toHaveBeenCalledWith('kubectl get pods');

    fireEvent.scroll(input);
    expect(input.scrollLeft).toBe(0);
  });
});
