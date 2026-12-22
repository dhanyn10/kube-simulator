import React from 'react';
import { classNames } from '@/lib/utils';
import type { CommandDecoration } from './useCommandDecorations';
import { TerminalLogBody, type TerminalLogBodyProps } from './TerminalLogBody';
import { CommandOverviewRuler } from './CommandOverviewRuler';

const EMPTY_COMMAND_DECORATIONS: CommandDecoration[] = [];

interface TerminalPanelLogsAreaProps {
  readonly terminalActiveTab: 'activity' | 'logs';
  readonly colorMode: 'dark' | 'light';
  readonly decorations: CommandDecoration[];
  readonly contentAreaRef: React.RefObject<HTMLDivElement | null>;
  readonly terminalEndRef: React.RefObject<HTMLDivElement | null>;
  readonly handleScroll: () => void;
  readonly scrollToCommand: (lineIndex: number) => void;
  readonly logBodyProps: Omit<TerminalLogBodyProps, 'commandDecorations'>;
}

export const TerminalPanelLogsArea = ({
  terminalActiveTab,
  colorMode,
  decorations,
  contentAreaRef,
  terminalEndRef,
  handleScroll,
  scrollToCommand,
  logBodyProps,
}: TerminalPanelLogsAreaProps) => (
  <div className="relative flex min-h-0 flex-1">
    <div
      ref={contentAreaRef}
      onScroll={handleScroll}
      className={classNames(
        "terminal-content-area custom-scrollbar",
        terminalActiveTab === 'activity' && decorations.length > 0 && "terminal-content-area-with-ruler",
        colorMode === 'dark' ? "bg-slate-950/40" : "bg-slate-50/30"
      )}
    >
      <TerminalLogBody
        {...logBodyProps}
        commandDecorations={terminalActiveTab === 'activity' ? decorations : EMPTY_COMMAND_DECORATIONS}
      />
      <div ref={terminalEndRef} />
    </div>
    {terminalActiveTab === 'activity' && decorations.length > 0 && (
      <CommandOverviewRuler
        decorations={decorations}
        onSelect={scrollToCommand}
        colorMode={colorMode}
      />
    )}
  </div>
);
