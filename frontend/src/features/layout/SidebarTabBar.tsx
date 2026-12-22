import type { RefObject } from 'react';
import {
  Layout,
  Layers,
  FileCode,
  Check,
  ChevronDown,
  History,
  ExternalLink,
} from 'lucide-react';
import { classNames } from '@/lib/utils';
import {
  TabType,
  getRightSidebarTabClass,
  getRightSidebarDropdownToggleClass,
} from './rightSidebarHelpers';

interface SidebarTabBarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  isCanvasDropdownOpen: boolean;
  setIsCanvasDropdownOpen: (open: boolean) => void;
  canvasDropdownRef: RefObject<HTMLDivElement | null>;
  canvasWidgets: any[];
  visibleWidgets: string[];
  toggleWidget: (id: string) => void;
  onExportYaml: () => void;
  onDetachSidebar?: () => void;
  colorMode: 'dark' | 'light';
}

/**
 * Right sidebar tab bar (Activity / Logs): includes the canvas dropdown toggle,
 * widget visibility toggles, log export and detach sidebar controls.
 *
 * @param props - `SidebarTabBarProps` (activeTab, setActiveTab, canvas dropdown state + ref, widgets, toggles, callbacks).
 * @returns Tab bar JSX.
 */
export const SidebarTabBar = ({
  activeTab,
  setActiveTab,
  isCanvasDropdownOpen,
  setIsCanvasDropdownOpen,
  canvasDropdownRef,
  canvasWidgets,
  visibleWidgets,
  toggleWidget,
  onExportYaml,
  onDetachSidebar,
  colorMode
}: SidebarTabBarProps) => {
  return (
    <div className={classNames(
      "right-sidebar-tab-bar flex items-center",
      colorMode === 'dark' ? "bg-slate-950/50 border-slate-800" : "bg-slate-50/50 border-slate-200"
    )}>
      <div className="flex-1 flex h-8 mx-0.5 relative" ref={canvasDropdownRef}>
        <button
          type="button"
          onClick={() => setActiveTab('canvas')}
          className={classNames(
            "flex-1 flex items-center justify-center gap-1 rounded-l-md text-[10px] font-bold uppercase tracking-wider transition-all px-1",
            getRightSidebarTabClass('canvas', activeTab, colorMode)
          )}
        >
          <Layers size={13} />
          <span className="truncate">Canvas</span>
        </button>
        <button
          type="button"
          data-testid="canvas-dropdown-toggle"
          onClick={() => {
            setIsCanvasDropdownOpen(!isCanvasDropdownOpen);
            setActiveTab('canvas');
          }}
          className={classNames(
            "px-1 flex items-center justify-center border-l rounded-r-md transition-all",
            getRightSidebarDropdownToggleClass(activeTab, colorMode)
          )}
        >
          <ChevronDown size={11} className={classNames("transition-transform", isCanvasDropdownOpen && "rotate-180")} />
        </button>

        {isCanvasDropdownOpen && (
          <div className={classNames(
            "right-sidebar-dropdown-menu",
            colorMode === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
          )}>
            {canvasWidgets.map((w) => (
              <button
                type="button"
                key={w.id}
                onClick={() => toggleWidget(w.id)}
                className={classNames(
                  "w-full px-3 py-1.5 text-[10px] flex items-center justify-between transition-colors text-left",
                  colorMode === 'dark'
                    ? "hover:bg-slate-800 text-slate-300 hover:text-white"
                    : "hover:bg-slate-50 text-slate-700 hover:text-blue-700"
                )}
              >
                <div className="flex items-center gap-2">
                  <w.icon size={12} className="opacity-70" />
                  <span className="font-medium uppercase tracking-wider">{w.label}</span>
                </div>
                {visibleWidgets.includes(w.id) && <Check size={12} className="text-blue-500" />}
              </button>
            ))}
            <div className={classNames("h-px my-1", colorMode === 'dark' ? "bg-slate-800" : "bg-slate-100")} />
            <button
              type="button"
              data-testid="open-yaml-inspector"
              onClick={() => {
                onExportYaml();
                setIsCanvasDropdownOpen(false);
              }}
              className={classNames(
                "w-full px-3 py-1.5 text-[10px] flex items-center gap-2 transition-colors text-left",
                colorMode === 'dark'
                  ? "hover:bg-slate-800 text-slate-300 hover:text-white"
                  : "hover:bg-slate-50 text-slate-700 hover:text-blue-700"
              )}
            >
              <FileCode size={12} className="opacity-70" />
              <span className="font-medium uppercase tracking-wider">Open YAML Inspector</span>
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setActiveTab('settings')}
        className={classNames(
          "flex-1 flex items-center justify-center gap-1 h-8 mx-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all px-1",
          getRightSidebarTabClass('settings', activeTab, colorMode)
        )}
      >
        <Layout size={13} />
        <span className="truncate">Settings</span>
      </button>

      <button
        type="button"
        onClick={() => setActiveTab('history')}
        className={classNames(
          "flex-1 flex items-center justify-center gap-1 h-8 mx-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all px-1",
          getRightSidebarTabClass('history', activeTab, colorMode)
        )}
      >
        <History size={13} />
        <span className="truncate">History</span>
      </button>

      {onDetachSidebar && (
        <button
          type="button"
          data-testid="right-sidebar-detach-btn"
          onClick={onDetachSidebar}
          title="Detach Configuration Window"
          aria-label="Detach Configuration Window"
          className={classNames(
            "flex items-center justify-center h-8 px-1.5 mx-0.5 rounded-md transition-colors text-slate-400 hover:text-slate-200",
            colorMode === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-100 hover:text-slate-700"
          )}
        >
          <ExternalLink size={13} />
        </button>
      )}

    </div>
  );
};
