import { Search } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface TerminalSearchFilterProps {
  isDark: boolean;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

export const TerminalSearchFilter = ({
  isDark,
  searchQuery,
  setSearchQuery,
}: TerminalSearchFilterProps) => (
  <div data-testid="terminal-filter-section" className="relative w-36">
    <Search size={10} className={classNames("search-input-icon-sm", isDark ? "text-slate-500" : "text-slate-400")} />
    <input
      type="text"
      placeholder="Filter logs..."
      value={searchQuery}
      onChange={(e) => setSearchQuery(e.target.value)}
      className={classNames(
        "w-full border rounded pl-7 pr-2 py-0.5 text-[10px] outline-none focus:border-blue-500/50",
        isDark
          ? "bg-slate-900/60 border-slate-800 text-slate-300 placeholder-slate-600"
          : "bg-slate-50 border-slate-200 text-slate-700 placeholder-slate-400"
      )}
    />
  </div>
);
