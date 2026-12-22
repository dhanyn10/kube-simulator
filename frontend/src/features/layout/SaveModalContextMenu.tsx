import React from 'react';
import { Sun, Moon, PackageOpen, FolderOpen, Trash2, X } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { RecentFileItem as RecentProjectItem } from './fileBackstageHelpers';

interface SaveModalContextMenuProps {
  readonly contextMenu: { x: number; y: number; item: RecentProjectItem | null } | null;
  readonly contextMenuRef: React.RefObject<HTMLDivElement | null>;
  readonly position: { top: number; left: number };
  readonly colorMode: string;
  readonly toggleColorMode: () => void;
  readonly setContextMenu: (val: null) => void;
  readonly handleRestoreFile: (item: RecentProjectItem) => void;
  readonly handleOpenFolder: (item: RecentProjectItem) => void;
  readonly handleDeleteFile: (item: RecentProjectItem) => void;
  readonly onClose: () => void;
}

export const SaveModalContextMenu: React.FC<SaveModalContextMenuProps> = ({
  contextMenu,
  contextMenuRef,
  position,
  colorMode,
  toggleColorMode,
  setContextMenu,
  handleRestoreFile,
  handleOpenFolder,
  handleDeleteFile,
  onClose,
}) => {
  if (!contextMenu) return null;

  const isDark = colorMode === 'dark';

  return (
    <div
      ref={contextMenuRef}
      role="menu"
      tabIndex={-1}
      aria-label="Save modal context menu"
      style={{ top: position.top, left: position.left }}
      className={classNames(
        "save-modal-context-menu",
        isDark
          ? "bg-slate-900/95 border-slate-700/80 text-slate-200 shadow-black/50"
          : "bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/50"
      )}
    >
      {/* 1. Change Theme */}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          toggleColorMode();
          setContextMenu(null);
        }}
        className={classNames(
          "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors",
          isDark ? "hover:bg-slate-800 text-slate-200" : "hover:bg-slate-100 text-slate-700"
        )}
      >
        {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-600" />}
        <span>Change Theme</span>
      </button>

      {/* 2. Load Profile */}
      {contextMenu.item && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetItem = contextMenu.item;
              setContextMenu(null);
              if (targetItem) void handleRestoreFile(targetItem);
            }}
            className={classNames(
              "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors text-blue-400 hover:text-blue-300 cursor-pointer",
              isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
            )}
          >
            <PackageOpen size={14} />
            <span>Load Profile</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetItem = contextMenu.item;
              setContextMenu(null);
              if (targetItem) void handleOpenFolder(targetItem);
            }}
            className={classNames(
              "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors text-emerald-400 hover:text-emerald-300 cursor-pointer",
              isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
            )}
          >
            <FolderOpen size={14} />
            <span>Open Folder Location</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetItem = contextMenu.item;
              setContextMenu(null);
              if (targetItem) void handleDeleteFile(targetItem);
            }}
            className={classNames(
              "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors text-rose-400 hover:text-rose-300 cursor-pointer",
              isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
            )}
          >
            <Trash2 size={14} />
            <span>Delete Document</span>
          </button>
        </>
      )}

      <div className={classNames("my-1 border-t", isDark ? "border-slate-800" : "border-slate-100")} />

      {/* 3. Exit / Close */}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setContextMenu(null);
          onClose();
        }}
        className={classNames(
          "w-full px-3 py-2 text-left flex items-center gap-2 font-medium transition-colors text-rose-400 hover:text-rose-300",
          isDark ? "hover:bg-slate-800" : "hover:bg-slate-100"
        )}
      >
        <X size={14} />
        <span>Close</span>
      </button>
    </div>
  );
};
