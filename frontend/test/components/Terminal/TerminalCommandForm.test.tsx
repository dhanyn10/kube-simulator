import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { TerminalCommandForm } from '@/components/Terminal/TerminalCommandForm';
import { useFlowStore } from '@/store';
import { SuggestionItem } from '@/activities/terminal';

describe('TerminalCommandForm', () => {
  const defaultProps = {
    onSubmit: vi.fn((e) => e.preventDefault()),
    commandInput: '',
    onInputChange: vi.fn(),
    onKeyDown: vi.fn(),
    colorMode: 'dark' as const,
    isAutoscroll: true,
    onToggleAutoscroll: vi.fn(),
    suggestions: [
      { value: 'kubectl get pods', category: 'kubectl', label: 'kubectl get pods' },
    ] as SuggestionItem[],
    isDropdownOpen: false,
    selectedIndex: 0,
    selectedSubIndex: -1,
    onSelectSuggestion: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({ isAwaitingAdminPassword: false });
  });

  it('renders correctly in dark mode', () => {
    render(<TerminalCommandForm {...defaultProps} colorMode="dark" />);

    expect(screen.getByText('$')).toHaveClass('text-cyan-400');
    const input = screen.getByTestId('terminal-cli-input') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.placeholder).toContain('Type kubectl command');

    const checkbox = screen.getByTestId('autoscroll-checkbox-activity') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });

  it('renders correctly in light mode with light mode styling', () => {
    render(
      <TerminalCommandForm
        {...defaultProps}
        colorMode="light"
        isDropdownOpen={true}
      />
    );

    expect(screen.getByText('$')).toHaveClass('text-cyan-600');
    expect(screen.getByTestId('terminal-autocomplete-popup')).toHaveClass('bg-white');
  });

  it('handles isAwaitingAdminPassword password mode and hides dropdown popup', () => {
    useFlowStore.setState({ isAwaitingAdminPassword: true });

    render(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={true}
      />
    );

    const input = screen.getByTestId('terminal-cli-input') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.placeholder).toBe('Enter admin password (input hidden)...');

    // Dropdown should be hidden when awaiting admin password
    expect(screen.queryByTestId('terminal-autocomplete-popup')).toBeNull();
  });

  it('triggers callbacks on input change, key down, submit, and autoscroll checkbox toggle', () => {
    render(<TerminalCommandForm {...defaultProps} commandInput="kubectl get" />);

    const input = screen.getByTestId('terminal-cli-input');
    fireEvent.change(input, { target: { value: 'kubectl get pods' } });
    expect(defaultProps.onInputChange).toHaveBeenCalledWith('kubectl get pods');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(defaultProps.onKeyDown).toHaveBeenCalled();

    const form = input.closest('form')!;
    fireEvent.submit(form);
    expect(defaultProps.onSubmit).toHaveBeenCalled();

    const checkbox = screen.getByTestId('autoscroll-checkbox-activity');
    fireEvent.click(checkbox);
    expect(defaultProps.onToggleAutoscroll).toHaveBeenCalledWith(false);
  });

  it('clears hovered autocomplete pod name on mouseLeave and handles onHoverIndex', () => {
    const setHoveredAutocompletePodNameSpy = vi.spyOn(
      useFlowStore.getState(),
      'setHoveredAutocompletePodName'
    );
    const onHoverIndex = vi.fn();

    render(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={true}
        onHoverIndex={onHoverIndex}
      />
    );

    const popup = screen.getByTestId('terminal-autocomplete-popup');
    fireEvent.mouseLeave(popup);

    expect(setHoveredAutocompletePodNameSpy).toHaveBeenCalledWith(null);

    const suggestionItem = screen.getByText('kubectl get pods');
    fireEvent.mouseEnter(suggestionItem.closest('div')!);
    expect(onHoverIndex).toHaveBeenCalledWith(0);
  });

  it('renders shortcut hint in the autocomplete popup', () => {
    render(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={true}
      />
    );

    expect(screen.getByTestId('terminal-autocomplete-hint')).toHaveTextContent(
      'Tab accept · ↑↓ navigate · Alt+←→ sub-item · Esc close'
    );
  });

  it('wires combobox/listbox ARIA attributes and option ids', () => {
    const suggestions = [
      { value: 'kubectl get pods', category: 'Command', label: 'get pods' },
      { value: 'kubectl get services', category: 'Command', label: 'get services' },
    ] as SuggestionItem[];
    const { rerender } = render(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={true}
        suggestions={suggestions}
      />
    );

    const input = screen.getByRole('combobox');
    expect(input).toHaveAttribute('aria-label', 'Kube Console command input');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-autocomplete', 'list');

    const listboxId = input.getAttribute('aria-controls');
    expect(listboxId).toBeTruthy();
    const popup = screen.getByRole('list', { name: 'Command suggestions' });
    expect(popup).toHaveAttribute('id', listboxId);
    expect(input).toHaveAttribute('aria-activedescendant', `${listboxId}-option-0`);

    const optionRows = Array.from(popup.querySelectorAll('li[data-item-index]')) as HTMLElement[];
    expect(optionRows).toHaveLength(2);
    expect(optionRows[0]).toHaveAttribute('id', `${listboxId}-option-0`);
    expect(optionRows[1]).toHaveAttribute('id', `${listboxId}-option-1`);

    rerender(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={false}
        suggestions={suggestions}
      />
    );
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-activedescendant');
  });

  it('adapts popup width and placement to container and viewport space', () => {
    const { container } = render(
      <TerminalCommandForm
        {...defaultProps}
        isDropdownOpen={true}
      />
    );
    const root = container.firstChild as HTMLElement;
    const getRect = vi.spyOn(root, 'getBoundingClientRect');
    getRect.mockReturnValue({
      top: 700, bottom: 740, left: 0, right: 300, width: 300, height: 40,
      x: 0, y: 700, toJSON: () => ({}),
    });
    act(() => {
      globalThis.dispatchEvent(new Event('resize'));
    });

    const popup = screen.getByTestId('terminal-autocomplete-popup');
    expect(popup.style.width).toBe('284px');
    expect(popup.className).toContain('bottom-full');

    getRect.mockReturnValue({
      top: 100, bottom: 140, left: 0, right: 300, width: 300, height: 40,
      x: 0, y: 100, toJSON: () => ({}),
    });
    act(() => {
      globalThis.dispatchEvent(new Event('resize'));
    });

    expect(popup.className).toContain('top-full');
  });

  it('renders inline ghost completion only while the dropdown is open and not awaiting password', () => {
    const { rerender } = render(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={true}
        suggestions={[{ value: 'kubectl get pods', category: 'Command', label: 'get pods' }] as SuggestionItem[]}
      />
    );

    const ghost = screen.getByTestId('terminal-inline-completion');
    expect(ghost).toHaveTextContent(' pods');
    expect(ghost).toHaveAttribute('aria-hidden', 'true');

    rerender(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={false}
        suggestions={[{ value: 'kubectl get pods', category: 'Command', label: 'get pods' }] as SuggestionItem[]}
      />
    );
    expect(screen.queryByTestId('terminal-inline-completion')).toBeNull();

    act(() => {
      useFlowStore.setState({ isAwaitingAdminPassword: true });
    });
    rerender(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={true}
        suggestions={[{ value: 'kubectl get pods', category: 'Command', label: 'get pods' }] as SuggestionItem[]}
      />
    );
    expect(screen.queryByTestId('terminal-inline-completion')).toBeNull();
  });

  it('uses the active suggestion index for ghost completion when active selection changes', () => {
    const suggestions = [
      { value: 'kubectl get pods', category: 'Command', label: 'get pods' },
      { value: 'kubectl get svc', category: 'Command', label: 'get svc' },
    ] as SuggestionItem[];

    render(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={true}
        selectedIndex={1}
        hasActiveSelection={true}
        suggestions={suggestions}
      />
    );

    expect(screen.getByTestId('terminal-inline-completion')).toHaveTextContent(' svc');
  });

  it('hides ghost completion during IME composition and when caret is not collapsed at the end', () => {
    render(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={true}
        suggestions={[{ value: 'kubectl get pods', category: 'Command', label: 'get pods' }] as SuggestionItem[]}
      />
    );
    const input = screen.getByTestId('terminal-cli-input') as HTMLInputElement;
    expect(screen.getByTestId('terminal-inline-completion')).toBeInTheDocument();

    fireEvent.compositionStart(input);
    expect(screen.queryByTestId('terminal-inline-completion')).toBeNull();

    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.compositionEnd(input);
    expect(screen.getByTestId('terminal-inline-completion')).toBeInTheDocument();

    input.setSelectionRange(0, 0);
    fireEvent.select(input);
    expect(screen.queryByTestId('terminal-inline-completion')).toBeNull();

    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.select(input);
    expect(screen.getByTestId('terminal-inline-completion')).toBeInTheDocument();

    input.setSelectionRange(0, input.value.length);
    fireEvent.select(input);
    expect(screen.queryByTestId('terminal-inline-completion')).toBeNull();
  });

  it('offsets ghost completion by input horizontal scroll', () => {
    render(
      <TerminalCommandForm
        {...defaultProps}
        commandInput="kubectl get"
        isDropdownOpen={true}
        suggestions={[{ value: 'kubectl get pods', category: 'Command', label: 'get pods' }] as SuggestionItem[]}
      />
    );
    const input = screen.getByTestId('terminal-cli-input') as HTMLInputElement;
    input.scrollLeft = 24;
    fireEvent.scroll(input);

    expect(screen.getByTestId('terminal-inline-completion')).toHaveStyle({
      transform: 'translateX(-24px)',
    });
  });

  it('recalculates popup placement when ResizeObserver fires', () => {
    let resizeCallback: (() => void) | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        resizeCallback = callback;
      }
      observe = observe;
      disconnect = disconnect;
    });

    try {
      const { container } = render(
        <TerminalCommandForm
          {...defaultProps}
          isDropdownOpen={true}
        />
      );
      const root = container.firstChild as HTMLElement;
      const getRect = vi.spyOn(root, 'getBoundingClientRect');
      getRect.mockReturnValue({
        top: 700, bottom: 740, left: 0, right: 300, width: 300, height: 40,
        x: 0, y: 700, toJSON: () => ({}),
      });
      act(() => {
        resizeCallback?.();
      });
      const popup = screen.getByTestId('terminal-autocomplete-popup');
      expect(popup.className).toContain('bottom-full');
      expect(observe).toHaveBeenCalledTimes(2);

      getRect.mockReturnValue({
        top: 100, bottom: 140, left: 0, right: 300, width: 300, height: 40,
        x: 0, y: 100, toJSON: () => ({}),
      });
      act(() => {
        resizeCallback?.();
      });
      expect(popup.className).toContain('top-full');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
