import { Search, ExternalLink } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface SidebarHeaderProps {
  readonly colorMode: string;
  readonly searchTerm: string;
  readonly onSearchTermChange: (value: string) => void;
  readonly isDetached: boolean;
  readonly onDetachSidebar: () => void;
}

export const SidebarHeader = ({
  colorMode,
  searchTerm,
  onSearchTermChange,
  isDetached,
  onDetachSidebar,
}: SidebarHeaderProps) => {
  return (
    <div className={classNames("sidebar-header-area", colorMode === 'dark' ? "border-slate-800" : "border-slate-200")}>
      <div className="flex items-center justify-between">
        <p className={classNames("text-[10px] font-bold uppercase tracking-widest", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
          Components
        </p>
        {!isDetached && (
          <button
            type="button"
            data-testid="left-sidebar-detach-btn"
            onClick={onDetachSidebar}
            title="Detach Components Window"
            aria-label="Detach Components Window"
            className={classNames(
              "p-1 rounded transition-colors text-slate-400 hover:text-slate-200",
              colorMode === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-100 hover:text-slate-700"
            )}
          >
            <ExternalLink size={12} />
          </button>
        )}
      </div>
      <div className="relative">
        <Search className={classNames("search-input-icon-sm", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")} size={12} />
        <input
          type="text"
          placeholder="Search..."
          value={searchTerm}
          onChange={(e) => onSearchTermChange(e.target.value)}
          className={classNames(
            "sidebar-search-input",
            colorMode === 'dark' ? "bg-slate-950 border-slate-800 text-slate-200 placeholder:text-slate-600 focus:border-blue-500/50" : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
          )}
        />
      </div>
    </div>
  );
};
