import { Download, ExternalLink, Trash2, X } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface TerminalToolbarActionsProps {
  isDark: boolean;
  showExportLogs: boolean;
  handleExportLogs: () => void;
  clearTerminalLogs: () => void;
  setTerminalOpen: (open: boolean) => void;
  onDetachTerminal?: () => void;
  onAttachTerminal?: () => void;
}

export const TerminalToolbarActions = ({
  isDark,
  showExportLogs,
  handleExportLogs,
  clearTerminalLogs,
  setTerminalOpen,
  onDetachTerminal,
  onAttachTerminal,
}: TerminalToolbarActionsProps) => {
  const actionButtonClass = classNames(
    "terminal-action-btn",
    isDark ? "hover:bg-slate-800 text-slate-500 hover:text-slate-200" : "hover:bg-slate-100 text-slate-400 hover:text-slate-700"
  );

  return (
    <>
      {onDetachTerminal && (
        <button
          type="button"
          onClick={onDetachTerminal}
          title="Detach Terminal Window"
          aria-label="Detach Terminal Window"
          data-testid="terminal-detach-btn"
          className={actionButtonClass}
        >
          <ExternalLink size={12} />
        </button>
      )}
      {showExportLogs && (
        <button
          type="button"
          onClick={handleExportLogs}
          title="Export Log File"
          data-testid="terminal-export-log-btn"
          className={actionButtonClass}
        >
          <Download size={12} />
        </button>
      )}
      <button
        type="button"
        onClick={clearTerminalLogs}
        title="Clear Terminal Output"
        className={actionButtonClass}
      >
        <Trash2 size={12} />
      </button>
      <button
        type="button"
        onClick={() => (onAttachTerminal ? onAttachTerminal() : setTerminalOpen(false))}
        title={onAttachTerminal ? 'Attach to Main Window' : 'Minimize Panel'}
        aria-label={onAttachTerminal ? 'Attach to Main Window' : 'Minimize Panel'}
        className={actionButtonClass}
      >
        <X size={12} />
      </button>
    </>
  );
};
