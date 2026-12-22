import type { DragEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { K8sResourceType } from '@/types';
import { classNames } from '@/lib/utils';
import { ITEM_STYLES } from './sidebarHelpers';
import type { SidebarItem } from './sidebarItems';

interface SidebarSectionProps {
  readonly title: string;
  readonly items: SidebarItem[];
  readonly isExpanded: boolean;
  readonly onToggle: () => void;
  readonly onAddNode: (type: K8sResourceType) => void;
  readonly onDragStart: (event: DragEvent, type: K8sResourceType) => void;
  readonly onDragEnd: () => void;
  readonly colorMode: string;
}

export const SidebarSection = ({
  title,
  items,
  isExpanded,
  onToggle,
  onAddNode,
  onDragStart,
  onDragEnd,
  colorMode
}: SidebarSectionProps) => {
  if (items.length === 0) return null;

  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        className={classNames(
          "sidebar-section-toggle-btn",
          colorMode === 'dark' ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-600"
        )}
      >
        {title}
        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      <div className={classNames(
        "grid gap-2 mt-1 overflow-hidden transition-all", 
        isExpanded ? "max-h-[500px] opacity-100 visible" : "max-h-0 opacity-0 invisible"
      )}>
        {items.map(({ type, icon: Icon, label, desc }) => {
          const style = ITEM_STYLES[type] || ITEM_STYLES.Namespace;
          const isNonDraggable = type === 'IAM' || type === 'Worker';

          return (
            <button
              type="button"
              key={type}
              id={`sidebar-item-${type}`}
              onClick={() => onAddNode(type)}
              onDragStart={(event) => {
                if (isNonDraggable) {
                  event.preventDefault();
                  onAddNode(type);
                } else {
                  onDragStart(event, type);
                }
              }}
              onDragEnd={onDragEnd}
              draggable={!isNonDraggable}
              className={classNames(
                "sidebar-item-card group",
                colorMode === 'dark' ? "bg-slate-800 border-slate-700 hover:bg-slate-700/50" : "bg-white border-slate-200 hover:bg-slate-50",
                style.border
              )}
            >
              <div className={classNames(
                "p-1.5 rounded transition-colors",
                colorMode === 'dark' ? "bg-slate-900/50" : "bg-slate-100",
                style.text
              )}>
                <Icon size={16} />
              </div>
              <div className="text-left overflow-hidden">
                <div className={classNames("text-xs font-semibold", colorMode === 'dark' ? "text-slate-200" : "text-slate-800")}>
                  {label}
                </div>
                <div className={classNames("text-[9px] font-medium truncate", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
                  {desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
