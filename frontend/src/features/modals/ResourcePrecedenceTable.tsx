import React from 'react';
import { GripVertical, Edit2, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { checkIsKeyOverridden } from './configMapPrecedenceHelpers';
import { getItemDataPairs } from './resourcePrecedenceViewHelpers';

export const PrecedenceTableHeader: React.FC<{ readonly isDark: boolean }> = ({ isDark }) => (
  <thead
    className={classNames(
      "text-[10px] uppercase font-bold tracking-wider select-none border-b",
      isDark ? "bg-slate-900/90 text-slate-400 border-slate-800" : "bg-slate-100 text-slate-600 border-slate-200"
    )}
  >
    <tr>
      <th className="py-2 px-3 font-mono">ID</th>
      <th className="py-2 px-3 font-mono">Key</th>
      <th className="py-2 px-3 font-mono">Value</th>
      <th className="py-2 px-3 text-right">Actions</th>
    </tr>
  </thead>
);

interface PrecedenceItemRowProps {
  readonly item: OverviewItem;
  readonly kv: { key: string; value: string };
  readonly kvIdx: number;
  readonly isLastRowOfCm: boolean;
  readonly cmIndex: number;
  readonly isOverridden: boolean;
  readonly overriddenByName?: string;
  readonly isDark: boolean;
  readonly isDragging: boolean;
  readonly isDragOver: boolean;
  readonly prefix: string;
  readonly accentColor: 'teal' | 'rose';
  readonly dragHandleButton: React.ReactNode;
  readonly actionButtons: React.ReactNode;
  readonly onDragOver: (event: React.DragEvent, index: number) => void;
  readonly onDrop: (event: React.DragEvent, index: number) => void;
}

const PrecedenceItemRow: React.FC<PrecedenceItemRowProps> = ({
  item,
  kv,
  kvIdx,
  isLastRowOfCm,
  cmIndex,
  isOverridden,
  overriddenByName,
  isDark,
  isDragging,
  isDragOver,
  prefix,
  accentColor,
  dragHandleButton,
  actionButtons,
  onDragOver,
  onDrop,
}) => {
  const activeColor = accentColor === 'rose' ? "text-rose-400 font-semibold" : "text-teal-400 font-semibold";
  const dragOverBorder = accentColor === 'rose' ? "border-t-2 border-rose-500 bg-rose-500/10" : "border-t-2 border-teal-500 bg-teal-500/10";

  return (
    <tr
      key={`precedence-row-${item.id}-${kv.key}-${kvIdx}`}
      onDragOver={(event) => onDragOver(event, cmIndex)}
      onDrop={(event) => onDrop(event, cmIndex)}
      className={classNames(
        "text-xs transition-colors group",
        isLastRowOfCm ? "border-b border-slate-700/60" : "border-b border-slate-800/30",
        isDark ? "hover:bg-slate-800/30" : "hover:bg-slate-50",
        isDragging && "opacity-40",
        isDragOver && dragOverBorder
      )}
    >
      <td className="py-2 px-3 font-mono text-[11px]">
        {kvIdx === 0 ? (
          <div className="flex items-center gap-1.5">
            {dragHandleButton}
            <span
              data-testid={`${prefix}-id-${item.id}`}
              className={classNames("font-semibold truncate block max-w-[150px]", accentColor === 'rose' ? "text-rose-400" : "text-teal-400")}
            >
              {item.name || item.id}
            </span>
          </div>
        ) : (
          <span className="text-slate-600 text-[10px] pl-6 block">↳</span>
        )}
      </td>
      <td className="py-2 px-3 font-mono">
        {isOverridden ? (
          <span
            data-testid={`${prefix}-key-${kv.key}-overridden`}
            className="line-through decoration-rose-500/80 decoration-2 text-slate-400 font-semibold cursor-help"
            title={`overridden by ${overriddenByName}`}
          >
            {kv.key}
            <span className="sr-only"> (overridden by {overriddenByName})</span>
          </span>
        ) : (
          <span data-testid={`${prefix}-key-${kv.key}-active`} className={activeColor}>
            {kv.key}
          </span>
        )}
      </td>
      <td className="py-2 px-3 font-mono">
        {isOverridden ? (
          <span
            data-testid={`${prefix}-val-${kv.key}-overridden`}
            className="line-through decoration-rose-500/80 decoration-2 text-slate-400 cursor-help"
            title={`overridden by ${overriddenByName}`}
          >
            {kv.value}
          </span>
        ) : (
          <span data-testid={`${prefix}-val-${kv.key}-active`} className={isDark ? "text-slate-200" : "text-slate-800"}>
            {kv.value}
          </span>
        )}
      </td>
      <td className="py-2 px-3 text-right">
        {kvIdx === 0 ? actionButtons : null}
      </td>
    </tr>
  );
};

interface ComponentRowGroupProps {
  readonly item: OverviewItem;
  readonly cmIndex: number;
  readonly totalCms: number;
  readonly groupItems: readonly OverviewItem[];
  readonly profileName: string;
  readonly isDark: boolean;
  readonly isDragging: boolean;
  readonly isDragOver: boolean;
  readonly prefix: string;
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly accentColor: 'teal' | 'rose';
  readonly onDragStart: (event: React.DragEvent, index: number) => void;
  readonly onDragOver: (event: React.DragEvent, index: number) => void;
  readonly onDrop: (event: React.DragEvent, index: number) => void;
  readonly onDragEnd: () => void;
  readonly onMoveItem: (from: number, to: number) => void;
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
}

export const ComponentRowGroup: React.FC<ComponentRowGroupProps> = ({
  item,
  cmIndex,
  totalCms,
  groupItems,
  profileName,
  isDark,
  isDragging,
  isDragOver,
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
  const data: Array<{ key: string; value: string }> = getItemDataPairs(item.rawItem);

  const dragHover = accentColor === 'rose' ? "hover:text-rose-400 hover:bg-rose-500/15" : "hover:text-teal-400 hover:bg-teal-500/15";
  const dragOverBorder = accentColor === 'rose' ? "border-t-2 border-rose-500 bg-rose-500/10" : "border-t-2 border-teal-500 bg-teal-500/10";
  const editHover = accentColor === 'rose' ? "hover:bg-rose-500/10 hover:text-rose-400" : "hover:bg-teal-500/10 hover:text-teal-400";

  const dragHandleButton = (
    <button
      type="button"
      draggable
      onDragStart={(event) => onDragStart(event, cmIndex)}
      onDragEnd={onDragEnd}
      onKeyDown={(event) => {
        if (event.key === 'ArrowUp' && cmIndex > 0) {
          event.preventDefault();
          onMoveItem(cmIndex, cmIndex - 1);
        } else if (event.key === 'ArrowDown' && cmIndex < totalCms - 1) {
          event.preventDefault();
          onMoveItem(cmIndex, cmIndex + 1);
        }
      }}
      data-testid={`${prefix}-drag-handle-${item.id}`}
      aria-label={`Drag to reorder ${item.id}`}
      title={`Drag to reorder ${resourceType} (or use Up/Down arrow keys)`}
      className={classNames(
        "p-1 rounded cursor-grab active:cursor-grabbing transition-all shrink-0 text-slate-400 opacity-60 group-hover:opacity-100 focus:opacity-100",
        dragHover
      )}
    >
      <GripVertical size={14} />
    </button>
  );

  const actionButtons = (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        title={`Edit ${resourceType} ${item.name || item.id}`}
        onClick={() => onEditItem(item)}
        className={classNames("p-1.5 rounded text-slate-400 transition-colors cursor-pointer", editHover)}
      >
        <Edit2 size={13} />
      </button>
      <button
        type="button"
        title={`Delete ${resourceType} ${item.name || item.id}`}
        onClick={() => onDeleteItem(item)}
        className="p-1.5 rounded hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );

  if (data.length === 0) {
    return (
      <tr
        key={`precedence-empty-${item.id}`}
        onDragOver={(event) => onDragOver(event, cmIndex)}
        onDrop={(event) => onDrop(event, cmIndex)}
        className={classNames(
          "border-b transition-colors group",
          isDark ? "border-slate-800/80 hover:bg-slate-800/30" : "border-slate-200 hover:bg-slate-50",
          isDragging && "opacity-40",
          isDragOver && dragOverBorder
        )}
      >
        <td className="py-2.5 px-3 font-mono text-[11px]">
          <div className="flex items-center gap-1.5">
            {dragHandleButton}
            <span
              data-testid={`${prefix}-id-${item.id}`}
              className={classNames("font-semibold truncate block max-w-[150px]", accentColor === 'rose' ? "text-rose-400" : "text-teal-400")}
            >
              {item.name || item.id}
            </span>
          </div>
        </td>
        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 italic">(none)</td>
        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 italic">-</td>
        <td className="py-2.5 px-3 text-right">{actionButtons}</td>
      </tr>
    );
  }

  return (
    <>
      {data.map((kv, kvIdx) => {
        const { isOverridden, overriddenByCmName } = checkIsKeyOverridden(
          kv.key,
          cmIndex,
          groupItems,
          profileName
        );
        const isLastRowOfCm = kvIdx === data.length - 1;

        return (
          <PrecedenceItemRow
            key={`precedence-row-${item.id}-${kv.key}-${kvIdx}`}
            item={item}
            kv={kv}
            kvIdx={kvIdx}
            isLastRowOfCm={isLastRowOfCm}
            cmIndex={cmIndex}
            isOverridden={isOverridden}
            overriddenByName={overriddenByCmName}
            isDark={isDark}
            isDragging={isDragging}
            isDragOver={isDragOver}
            prefix={prefix}
            accentColor={accentColor}
            dragHandleButton={dragHandleButton}
            actionButtons={actionButtons}
            onDragOver={onDragOver}
            onDrop={onDrop}
          />
        );
      })}
    </>
  );
};
