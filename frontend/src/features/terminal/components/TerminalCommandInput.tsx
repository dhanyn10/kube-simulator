import React, { useState } from 'react';
import { classNames } from '@/lib/utils';

const resolveGhostCompletion = (
  inlineCompletion: string,
  isComposing: boolean,
  hasCollapsedCaretAtEnd: boolean
): string => {
  if (!inlineCompletion || isComposing || !hasCollapsedCaretAtEnd) return '';
  return inlineCompletion;
};

const isCaretCollapsedAtEnd = (input: HTMLInputElement): boolean => {
  const start = input.selectionStart;
  const end = input.selectionEnd;
  if (start === null || end === null) return true;
  return start === end && start === input.value.length;
};

const getInputThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-200 placeholder-slate-700' : 'text-slate-800 placeholder-slate-300';

const getGhostThemeClass = (isDark: boolean): string =>
  isDark ? 'text-slate-600' : 'text-slate-400';

interface TerminalCommandInputProps {
  inputRef?: React.RefObject<HTMLInputElement>;
  commandInput: string;
  inlineCompletion: string;
  isDark: boolean;
  isAwaitingAdminPassword: boolean;
  showPopup: boolean;
  listboxId: string;
  activeOptionId?: string;
  onInputChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export const TerminalCommandInput = ({
  inputRef,
  commandInput,
  inlineCompletion,
  isDark,
  isAwaitingAdminPassword,
  showPopup,
  listboxId,
  activeOptionId,
  onInputChange,
  onKeyDown,
}: TerminalCommandInputProps) => {
  const [isComposing, setIsComposing] = useState(false);
  const [hasCollapsedCaretAtEnd, setHasCollapsedCaretAtEnd] = useState(true);
  const [inputScrollLeft, setInputScrollLeft] = useState(0);

  const syncInputState = (input: HTMLInputElement) => {
    setHasCollapsedCaretAtEnd(isCaretCollapsedAtEnd(input));
    setInputScrollLeft(input.scrollLeft || 0);
  };

  const ghostCompletion = resolveGhostCompletion(
    inlineCompletion,
    isComposing,
    hasCollapsedCaretAtEnd
  );
  const inputType = isAwaitingAdminPassword ? 'password' : 'text';
  const ariaLabel = isAwaitingAdminPassword ? 'Admin password' : 'Kube Console command input';
  const placeholder = isAwaitingAdminPassword
    ? 'Enter admin password (input hidden)...'
    : "Type kubectl command (e.g. 'help', 'kubectl get pods')...";

  return (
    <div className="relative flex-1 min-w-0 overflow-hidden">
      <input
        ref={inputRef}
        type={inputType}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={showPopup}
        aria-controls={showPopup ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        aria-autocomplete="list"
        value={commandInput}
        onChange={(e) => {
          onInputChange(e.target.value);
          syncInputState(e.target);
        }}
        onKeyDown={onKeyDown}
        onSelect={(e) => syncInputState(e.currentTarget)}
        onScroll={(e) => setInputScrollLeft(e.currentTarget.scrollLeft || 0)}
        onCompositionStart={() => setIsComposing(true)}
        onCompositionEnd={(e) => {
          setIsComposing(false);
          syncInputState(e.currentTarget);
        }}
        spellCheck="false"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        placeholder={placeholder}
        className={classNames(
          'w-full bg-transparent outline-none border-none font-mono text-[11px] p-0 focus:ring-0',
          getInputThemeClass(isDark)
        )}
        data-testid="terminal-cli-input"
      />
      {ghostCompletion && (
        <span
          data-testid="terminal-inline-completion"
          aria-hidden="true"
          style={{ transform: `translateX(-${inputScrollLeft}px)` }}
          className={classNames(
            'pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden whitespace-pre select-none font-mono text-[11px]',
            getGhostThemeClass(isDark)
          )}
        >
          <span className="invisible">{commandInput}</span>
          <span>{ghostCompletion}</span>
        </span>
      )}
    </div>
  );
};
