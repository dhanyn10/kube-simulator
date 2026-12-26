import { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useContextMenuPosition } from '@/hooks/contextMenuUtils';
import { useOutsideContextMenu } from '@/hooks/useOutsideContextMenu';

interface TerminalContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  colorMode: 'dark' | 'light';
  showAuth: boolean;
  onToggleAuth: () => void;
  showFilterLogs: boolean;
  onToggleFilterLogs: () => void;
  showExportLogs: boolean;
  onToggleExportLogs: () => void;
  onDetachTerminal?: () => void;
}

export const TerminalContextMenu = ({
  x,
  y,
  onClose,
  colorMode,
  showAuth,
  onToggleAuth,
  showFilterLogs,
  onToggleFilterLogs,
  showExportLogs,
  onToggleExportLogs,
  onDetachTerminal,
}: TerminalContextMenuProps) => {
  const isDark = colorMode === 'dark';
  const menuRef = useRef<HTMLDivElement>(null);
  const position = useContextMenuPosition(x, y, menuRef);

  useOutsideContextMenu(menuRef, true, onClose);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const items = [
    { id: 'auth', label: 'Auth', checked: showAuth, onToggle: onToggleAuth },
    { id: 'filter-logs', label: 'Filter logs', checked: showFilterLogs, onToggle: onToggleFilterLogs },
    { id: 'export-log-file', label: 'Export log file', checked: showExportLogs, onToggle: onToggleExportLogs },
  ];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      aria-label="Terminal context menu"
      data-testid="terminal-context-menu"
      style={{ top: position.top, left: position.left }}
      className={classNames(
        "fixed z-[700] min-w-[170px] p-1 rounded-md border shadow-2xl outline-none select-none text-[12px] font-sans",
        isDark
          ? "bg-[#1f242c] border-slate-700/80 text-slate-200"
          : "bg-white border-slate-200 text-slate-800"
      )}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitemcheckbox"
          aria-checked={item.checked}
          data-testid={`terminal-context-${item.id}`}
          onClick={(event) => {
            event.stopPropagation();
            item.onToggle();
          }}
          className={classNames(
            "w-full px-2 py-1.5 rounded-[3px] text-xs flex items-center gap-2 transition-colors text-left cursor-pointer outline-none",
            isDark
              ? "hover:bg-blue-600 text-slate-200 hover:text-white"
              : "hover:bg-blue-600 text-slate-700 hover:text-white"
          )}
        >
          <span
            data-testid={`terminal-check-slot-${item.id}`}
            className="w-4 h-4 flex items-center justify-center shrink-0"
          >
            {item.checked && <Check size={14} className="stroke-[2.5]" />}
          </span>
          <span className="flex-1 truncate">{item.label}</span>
        </button>
      ))}
      {onDetachTerminal && (
        <button
          type="button"
          role="menuitem"
          data-testid="terminal-context-detach"
          onClick={(event) => {
            event.stopPropagation();
            onDetachTerminal();
            onClose();
          }}
          className={classNames(
            "w-full px-2 py-1.5 rounded-[3px] text-xs flex items-center gap-2 transition-colors text-left cursor-pointer outline-none",
            isDark
              ? "hover:bg-blue-600 text-slate-200 hover:text-white"
              : "hover:bg-blue-600 text-slate-700 hover:text-white"
          )}
        >
          <span data-testid="terminal-detach-slot" className="w-4 h-4 flex items-center justify-center shrink-0">
            <ExternalLink size={13} />
          </span>
          <span className="flex-1 truncate">Detach window</span>
        </button>
      )}
    </div>,
    document.body
  );
};
