import { FileCode, Terminal, Sun, Moon, Copy, Clipboard, Boxes, Box, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useContextMenuHandler } from './useContextMenu';
import { useContextMenuPosition } from '@/hooks/contextMenuUtils';
import { ContextMenuItem } from './ContextMenuItem';

interface ContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  onInspect: () => void;
  onDelete: () => void;
}

export const ContextMenu = ({ x, y, onClose, onInspect, onDelete }: ContextMenuProps) => {
  const {
    colorMode,
    toggleColorMode,
    nodes,
    menuRef,
    singleNode,
    canViewLogs,
    hasSelection,
    canGroup,
    isGrouped,
    canPaste,
    selectedIds,
    groupNodes,
    ungroupNodes,
    copyNodes,
    pasteNodes,
    setTerminalOpen,
    setTerminalActiveTab,
    setTerminalSelectedResourceId,
    handleMenuKeyDown,
  } = useContextMenuHandler({ onClose });

  const position = useContextMenuPosition(x, y, menuRef);

  const dividerClass = classNames("h-px my-1", colorMode === 'dark' ? "bg-slate-800" : "bg-slate-100");

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-[700] cursor-default bg-transparent"
        aria-label="Close context menu"
        onClick={onClose}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
        onTouchStart={onClose}
        onContextMenu={(event) => { event.preventDefault(); onClose(); }}
      />
      <div
        ref={menuRef}
        role="menu"
        tabIndex={-1}
        aria-label="Canvas context menu"
        className={classNames(
          "fixed min-w-[180px] py-1.5 rounded-xl border shadow-2xl z-[700] outline-none",
          colorMode === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
        )}
        style={{ left: position.left, top: position.top }}
        onKeyDown={handleMenuKeyDown}
      >
        {/* Inspect */}
        <ContextMenuItem
          icon={FileCode}
          iconClassName="text-blue-500"
          label="Inspect YAML"
          disabled={nodes.length === 0}
          colorMode={colorMode}
          onClick={() => { onInspect(); onClose(); }}
        />

        {canViewLogs && (
          <ContextMenuItem
            icon={Terminal}
            iconClassName="text-emerald-500"
            label="View logs (kubectl logs)"
            colorMode={colorMode}
            onClick={() => {
              setTerminalSelectedResourceId(singleNode.id);
              setTerminalActiveTab('logs');
              setTerminalOpen(true);
              onClose();
            }}
          />
        )}

        {/* Change Theme */}
        <ContextMenuItem
          icon={colorMode === 'dark' ? Sun : Moon}
          iconClassName={colorMode === 'dark' ? "text-yellow-400" : "text-blue-600"}
          label="Change Theme"
          colorMode={colorMode}
          onClick={() => { toggleColorMode(); onClose(); }}
        />

        <div className={dividerClass} />

        {/* Copy / Paste */}
        <ContextMenuItem
          icon={Copy}
          label="Copy"
          shortcut="Ctrl+C"
          disabled={!hasSelection}
          colorMode={colorMode}
          onClick={() => { copyNodes(); onClose(); }}
        />

        <ContextMenuItem
          icon={Clipboard}
          label="Paste"
          shortcut="Ctrl+V"
          disabled={!canPaste}
          colorMode={colorMode}
          onClick={() => { pasteNodes(); onClose(); }}
        />

        <div className={dividerClass} />

        {/* Group / Ungroup */}
        <ContextMenuItem
          icon={Boxes}
          iconClassName={canGroup ? "text-emerald-500" : ""}
          label="Group"
          shortcut="Ctrl+G"
          disabled={!canGroup}
          colorMode={colorMode}
          onClick={() => { groupNodes(selectedIds); onClose(); }}
        />

        <ContextMenuItem
          icon={Box}
          label="Ungroup"
          shortcut="Ctrl+U"
          disabled={!isGrouped}
          colorMode={colorMode}
          onClick={() => { ungroupNodes(selectedIds); onClose(); }}
        />

        <div className={dividerClass} />

        {/* Delete */}
        <ContextMenuItem
          icon={Trash2}
          label="Delete"
          shortcut="Del"
          disabled={!hasSelection}
          danger
          colorMode={colorMode}
          onClick={() => { onDelete(); onClose(); }}
        />
      </div>
    </>
  );
};
