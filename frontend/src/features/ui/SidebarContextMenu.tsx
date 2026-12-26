import { useRef } from 'react';
import { Sun, Moon, X, ExternalLink } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useContextMenuPosition } from '@/hooks/contextMenuUtils';

export { useSidebarContextMenu } from './useSidebarContextMenu';

interface SidebarContextMenuProps {
  readonly x: number;
  readonly y: number;
  readonly colorMode: 'dark' | 'light';
  readonly toggleColorMode: () => void;
  readonly onDetachSidebar?: () => void;
  readonly onCloseSidebar?: () => void;
  readonly onCloseContextMenu: () => void;
  readonly testId?: string;
  readonly changeThemeTestId?: string;
  readonly detachTestId?: string;
  readonly closeTestId?: string;
}

export function SidebarContextMenu({
  x,
  y,
  colorMode,
  toggleColorMode,
  onDetachSidebar,
  onCloseSidebar,
  onCloseContextMenu,
  testId = 'sidebar-context-menu',
  changeThemeTestId = 'context-menu-change-theme',
  detachTestId = 'context-menu-detach-sidebar',
  closeTestId = 'context-menu-close-sidebar',
}: SidebarContextMenuProps) {
  const isDark = colorMode === 'dark';
  const menuRef = useRef<HTMLDivElement>(null);
  const position = useContextMenuPosition(x, y, menuRef);

  return (
    <div
      ref={menuRef}
      data-testid={testId}
      style={{ top: position.top, left: position.left }}
      className={classNames(
        "fixed z-[700] min-w-[150px] py-1 rounded-lg border shadow-2xl",
        isDark ? "bg-slate-900 border-slate-800 text-slate-200" : "bg-white border-slate-200 text-slate-800"
      )}
    >
      <button
        type="button"
        data-testid={changeThemeTestId}
        onClick={(event) => {
          event.stopPropagation();
          toggleColorMode();
          onCloseContextMenu();
        }}
        className={classNames(
          "w-full px-3 py-1.5 text-xs font-medium flex items-center gap-2 transition-colors text-left",
          isDark ? "hover:bg-slate-800 hover:text-white" : "hover:bg-slate-100 hover:text-slate-900"
        )}
      >
        {isDark ? <Sun size={14} className="text-yellow-400" /> : <Moon size={14} className="text-blue-600" />}
        Change Theme
      </button>
      {onDetachSidebar && (
        <button
          type="button"
          data-testid={detachTestId}
          onClick={(event) => {
            event.stopPropagation();
            onDetachSidebar();
            onCloseContextMenu();
          }}
          className={classNames(
            "w-full px-3 py-1.5 text-xs font-medium flex items-center gap-2 transition-colors text-left text-sky-500",
            isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
          )}
        >
          <ExternalLink size={14} />
          Detach Window
        </button>
      )}
      <div className={classNames("h-px my-1", isDark ? "bg-slate-800" : "bg-slate-200")} />
      <button
        type="button"
        data-testid={closeTestId}
        onClick={(event) => {
          event.stopPropagation();
          if (onCloseSidebar) {
            onCloseSidebar();
          }
          onCloseContextMenu();
        }}
        className={classNames(
          "w-full px-3 py-1.5 text-xs font-medium flex items-center gap-2 transition-colors text-left text-red-500",
          isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
        )}
      >
        <X size={14} />
        Close
      </button>
    </div>
  );
}
