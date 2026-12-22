import React from 'react';
import { ArrowDownLeft, X, Terminal as TerminalIcon } from 'lucide-react';
import { getBackendGateway } from '@/gateway';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import type { TerminalSyncActions } from './useTerminalSync';
import { TerminalPanel } from './TerminalPanel';

/** Props for the detached terminal window shell. */
export interface DetachedTerminalProps {
  /** Cross-window actions supplied by the main window's terminal sync hook. */
  syncActions: TerminalSyncActions;
}

/**
 * DetachedTerminal hosts the Kube Terminal inside an isolated Wails window.
 * Its title bar keeps the window draggable and offers an attach-back control.
 */
export const DetachedTerminal: React.FC<DetachedTerminalProps> = ({ syncActions }) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';

  const handleAttachBack = () => {
    syncActions.broadcastAttachTerminal();
    getBackendGateway().emitEvent('terminal-attach-request');
    globalThis.setTimeout(() => (globalThis as any).close?.(), 50);
  };

  return (
    <div
      className={classNames(
        'flex flex-col h-screen w-screen overflow-hidden select-none font-sans',
        isDark ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-800'
      )}
    >
      <header
        style={{ '--wails-draggable': 'drag' } as React.CSSProperties}
        className={classNames(
          'h-9 px-3 flex items-center justify-between border-b shrink-0 text-xs font-semibold select-none',
          isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
        )}
      >
        <span className="flex items-center gap-1.5 font-bold tracking-tight text-[11px] uppercase text-blue-500">
          <TerminalIcon size={13} />
          Kube Terminal
        </span>
        <div style={{ '--wails-draggable': 'none' } as React.CSSProperties} className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleAttachBack}
            data-testid="attach-terminal-btn"
            title="Attach to Main Window"
            aria-label="Attach to Main Window"
            className={classNames(
              'px-2 py-1 rounded flex items-center gap-1 text-[11px] font-medium transition-colors',
              isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            )}
          >
            <ArrowDownLeft size={13} />
            <span>Attach</span>
          </button>
          <button
            type="button"
            onClick={handleAttachBack}
            data-testid="close-terminal-window-btn"
            title="Close / Re-attach"
            aria-label="Close / Re-attach"
            className={classNames(
              'p-1 rounded transition-colors text-slate-400 hover:text-rose-500',
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            )}
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative">
        <TerminalPanel
          isDetached
          syncActions={syncActions}
          onAttachTerminal={handleAttachBack}
        />
      </main>
    </div>
  );
};
