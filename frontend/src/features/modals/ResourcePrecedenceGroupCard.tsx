import React from 'react';
import { Box } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import {
  getComponentBadgeStyle,
  getComponentBoxColor,
} from './resourcePrecedenceViewHelpers';
import type { ComponentGroup } from './resourcePrecedenceViewHelpers';
import { ComponentRowGroup, PrecedenceTableHeader } from './ResourcePrecedenceTable';

interface ComponentGroupCardProps {
  readonly group: ComponentGroup;
  readonly profileName: string;
  readonly isDark: boolean;
  readonly draggedIndex: number | null;
  readonly dragOverIndex: number | null;
  readonly activeDragCompId: string | null;
  readonly prefix: string;
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly accentColor: 'teal' | 'rose';
  readonly onDragStart: (event: React.DragEvent, compId: string, index: number) => void;
  readonly onDragOver: (event: React.DragEvent, compId: string, index: number) => void;
  readonly onDrop: (event: React.DragEvent, compId: string, index: number) => void;
  readonly onDragEnd: () => void;
  readonly onMoveItem: (compId: string, from: number, to: number) => void;
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
}

export const ComponentGroupCard: React.FC<ComponentGroupCardProps> = ({
  group,
  profileName,
  isDark,
  draggedIndex,
  dragOverIndex,
  activeDragCompId,
  prefix,
  resourceType,
  accentColor,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMoveItem,
  onEditItem,
  onDeleteItem,
}) => {
  const isRose = accentColor === 'rose';
  const boxColor = getComponentBoxColor(group.isCluster, isRose);
  const badgeStyle = getComponentBadgeStyle(group.isCluster, isRose);

  return (
    <div
      key={`comp-card-${group.componentId}-${group.componentLabel}`}
      className={classNames(
        "rounded-xl border overflow-hidden transition-all shadow-sm",
        isDark ? "bg-slate-900/60 border-slate-800" : "bg-white border-slate-200"
      )}
    >
      <div
        className={classNames(
          "px-3.5 py-2.5 border-b flex items-center justify-between gap-2.5",
          isDark ? "bg-slate-900 border-slate-800/80" : "bg-slate-50/80 border-slate-200"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Box size={14} className={boxColor} />
          <h3
            data-testid={`component-title-${group.componentId}`}
            className={classNames(
              "text-xs truncate",
              group.isCluster ? "font-normal text-slate-400 italic" : "font-bold text-slate-200"
            )}
          >
            {group.componentLabel}
          </h3>
          {group.componentType ? (
            <span className={classNames("px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider border", badgeStyle)}>
              {group.componentType}
            </span>
          ) : null}
        </div>
        <span className="text-[10px] text-slate-500 font-medium shrink-0">
          {group.items.length} {resourceType}{group.items.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <PrecedenceTableHeader isDark={isDark} />
          <tbody className="divide-y divide-slate-800/40">
            {group.items.map((item, index) => (
              <ComponentRowGroup
                key={`comp-row-${group.componentId}-${item.id}-${index}`}
                item={item}
                cmIndex={index}
                totalCms={group.items.length}
                groupItems={group.items}
                profileName={profileName}
                isDark={isDark}
                isDragging={activeDragCompId === group.componentId && draggedIndex === index}
                isDragOver={activeDragCompId === group.componentId && dragOverIndex === index}
                prefix={prefix}
                resourceType={resourceType}
                accentColor={accentColor}
                onDragStart={(event) => onDragStart(event, group.componentId, index)}
                onDragOver={(event) => onDragOver(event, group.componentId, index)}
                onDrop={(event) => onDrop(event, group.componentId, index)}
                onDragEnd={onDragEnd}
                onMoveItem={(from, to) => onMoveItem(group.componentId, from, to)}
                onEditItem={onEditItem}
                onDeleteItem={onDeleteItem}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
