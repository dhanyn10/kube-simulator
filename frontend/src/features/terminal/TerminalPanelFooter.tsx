import React from 'react';
import { classNames } from '@/lib/utils';
import { TerminalPaginationBar, type TerminalPaginationBarProps } from './TerminalPaginationBar';
import { TerminalCommandForm, type TerminalCommandFormProps } from './TerminalCommandForm';

interface TerminalPanelFooterProps {
  readonly terminalActiveTab: 'activity' | 'logs';
  readonly colorMode: 'dark' | 'light';
  readonly footerRef: React.RefObject<HTMLDivElement | null>;
  readonly pagination: TerminalPaginationBarProps;
  readonly commandForm: TerminalCommandFormProps;
}

export const TerminalPanelFooter = ({
  terminalActiveTab,
  colorMode,
  footerRef,
  pagination,
  commandForm,
}: TerminalPanelFooterProps) => (
  <div
    ref={footerRef}
    className={classNames(
      "terminal-footer",
      colorMode === 'dark'
        ? "border-slate-800 bg-slate-950/95 text-slate-400"
        : "border-slate-200 bg-white/95 text-slate-500"
    )}
  >
    {terminalActiveTab === 'logs' && pagination.filteredLogsLength > 0 && (
      <TerminalPaginationBar {...pagination} />
    )}

    {terminalActiveTab === 'activity' && (
      <TerminalCommandForm {...commandForm} />
    )}
  </div>
);
