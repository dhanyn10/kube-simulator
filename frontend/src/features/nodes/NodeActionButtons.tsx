import { Settings, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';

/**
 * Action buttons row for nodes (settings + delete buttons).
 */
export const NodeActionButtons = ({
  id,
  onDelete,
  colorMode,
  hideSettings,
  className = ""
}: {
  id: string;
  onDelete?: () => void;
  colorMode: string;
  hideSettings?: boolean;
  className?: string;
}) => (
  <div className={classNames("opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-all", className)}>
    {!hideSettings && (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          useFlowStore.getState().toggleNodeSettings(id);
        }}
        className={classNames(
          "p-1 rounded transition-all",
          colorMode === 'dark' ? "hover:bg-slate-700 text-slate-500 hover:text-blue-400" : "hover:bg-slate-100 text-slate-400 hover:text-blue-500"
        )}
      >
        <Settings size={12} />
      </button>
    )}
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        if (onDelete) {
          onDelete();
        } else {
          const store = useFlowStore.getState();
          const node = store.nodes.find((n) => n.id === id);
          if (node) {
            store.deleteNodes([node]);
          }
        }
      }}
      className={classNames(
        "p-1 rounded transition-all",
        colorMode === 'dark' ? "hover:bg-slate-700 text-slate-500 hover:text-red-400" : "hover:bg-slate-100 text-slate-400 hover:text-red-500"
      )}
    >
      <Trash2 size={12} />
    </button>
  </div>
);
