import React from 'react';
import { ChevronRight, ChevronDown, ArrowRight } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { CommandTreeNode } from './terminalCommandTreeHelpers';

interface TreeNodeItemProps {
  readonly node: CommandTreeNode;
  readonly level: number;
  readonly expandedNodes: Set<string>;
  readonly toggleExpand: (id: string) => void;
  readonly onSelectCommand: (cmd: string) => void;
  readonly colorMode: string;
}

const getNodeTextColor = (hasChildren: boolean, isDark: boolean): string => {
  if (hasChildren) {
    return isDark ? 'text-amber-400 font-bold' : 'text-amber-700 font-bold';
  }
  return isDark ? 'text-emerald-400' : 'text-emerald-700 font-medium';
};

const getItemContainerClass = (isDark: boolean, isExecutable: boolean): string => {
  if (isDark) {
    return classNames("hover:bg-slate-800/70 text-slate-200", isExecutable && "hover:bg-blue-950/40");
  }
  return classNames("hover:bg-slate-100 text-slate-800", isExecutable && "hover:bg-blue-50/80");
};

const TreeNodeChevron = ({
  isExpanded,
  nodeName,
  isDark,
  onClick,
}: {
  readonly isExpanded: boolean;
  readonly nodeName: string;
  readonly isDark: boolean;
  readonly onClick: (event: React.MouseEvent) => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={classNames(
      "p-0.5 rounded inline-flex items-center justify-center focus:outline-none focus:ring-1 focus:ring-blue-500",
      isDark ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-800"
    )}
    aria-label={isExpanded ? `Collapse ${nodeName}` : `Expand ${nodeName}`}
  >
    {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
  </button>
);

const TreeNodeRunButton = ({
  command,
  isDark,
  onSelectCommand,
}: {
  readonly command: string;
  readonly isDark: boolean;
  readonly onSelectCommand: (cmd: string) => void;
}) => (
  <button
    type="button"
    onClick={(event) => {
      event.stopPropagation();
      onSelectCommand(command);
    }}
    className={classNames(
      "flex items-center gap-1 text-[10px] font-mono font-medium px-2 py-0.5 rounded border transition-all shrink-0 ml-2 focus:outline-none focus:ring-1 focus:ring-blue-500",
      isDark
        ? "bg-blue-900/40 text-blue-300 border-blue-700/50 hover:bg-blue-800/60 hover:text-white"
        : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
    )}
    title={`Insert "${command}" into Kube Console`}
  >
    <span>Run</span>
    <ArrowRight size={10} />
  </button>
);

export const TreeNodeItem = ({
  node,
  level,
  expandedNodes,
  toggleExpand,
  onSelectCommand,
  colorMode,
}: TreeNodeItemProps) => {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isExpanded = expandedNodes.has(node.id);
  const isExecutable = Boolean(node.command);
  const isDark = colorMode === 'dark';

  const handleClick = () => {
    if (hasChildren) {
      toggleExpand(node.id);
    } else if (node.command) {
      onSelectCommand(node.command);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick();
    }
  };

  return (
    <div className="select-none">
      <div
        className={classNames(
          "w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg transition-colors group my-0.5 text-left",
          getItemContainerClass(isDark, isExecutable)
        )}
        style={{ paddingLeft: `${level * 18 + 10}px` }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {hasChildren ? (
            <TreeNodeChevron
              isExpanded={isExpanded}
              nodeName={node.name}
              isDark={isDark}
              onClick={(event) => {
                event.stopPropagation();
                toggleExpand(node.id);
              }}
            />
          ) : (
            <span className="w-3.5 h-3.5 inline-block shrink-0" />
          )}

          <button
            type="button"
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            className="flex items-center gap-2 truncate text-left border-none bg-transparent p-0 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
          >
            <span className={classNames("font-mono text-xs", getNodeTextColor(hasChildren, isDark))}>
              {node.name}
            </span>

            {node.description && (
              <span className={classNames(
                "text-[11px] truncate hidden sm:inline-block",
                isDark ? "text-slate-400" : "text-slate-500"
              )}>
                — {node.description}
              </span>
            )}
          </button>
        </div>

        {isExecutable && node.command && (
          <TreeNodeRunButton
            command={node.command}
            isDark={isDark}
            onSelectCommand={onSelectCommand}
          />
        )}
      </div>

      {hasChildren && isExpanded && node.children && (
        <div className={classNames("border-l ml-4", isDark ? "border-slate-800" : "border-slate-200")}>
          {node.children.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              level={level + 1}
              expandedNodes={expandedNodes}
              toggleExpand={toggleExpand}
              onSelectCommand={onSelectCommand}
              colorMode={colorMode}
            />
          ))}
        </div>
      )}
    </div>
  );
};
