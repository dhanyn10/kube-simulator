import { useState, useMemo } from 'react';
import { Terminal, Search } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { Modal } from '@/features/ui/Modal';
import {
  COMMAND_TREE_DATA,
  filterCommandTree,
  getAllNodeIds
} from './terminalCommandTreeHelpers';
import { TreeNodeItem } from './terminalCommandTreeNode';

/**
 * Modal browsing the full terminal command tree (kubectl/get/describe/etc. from `COMMAND_TREE_DATA`)
 * with search and run-on-click.
 */
export const TerminalCommandTreeModal = () => {
  const isOpen = useFlowStore((state) => state.isTerminalCommandTreeModalOpen);
  const onClose = () => useFlowStore.getState().setTerminalCommandTreeModalOpen(false);
  const colorMode = useFlowStore((state) => state.colorMode);
  const setTerminalOpen = useFlowStore((state) => state.setTerminalOpen);
  const setTerminalActiveTab = useFlowStore((state) => state.setTerminalActiveTab);

  const [searchTerm, setSearchTerm] = useState('');
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(
    () => new Set(['kubectl', 'kubectl-get'])
  );

  const filteredTree = useMemo(() => {
    return filterCommandTree(COMMAND_TREE_DATA, searchTerm);
  }, [searchTerm]);

  const allIds = useMemo(() => getAllNodeIds(COMMAND_TREE_DATA), []);

  const toggleExpand = (id: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const expandAll = () => setExpandedNodes(new Set(allIds));
  const collapseAll = () => setExpandedNodes(new Set());

  const handleSelectCommand = (cmd: string) => {
    setTerminalOpen(true);
    setTerminalActiveTab('activity');
    onClose();
    setTimeout(() => {
      if (typeof globalThis !== 'undefined' && typeof globalThis.dispatchEvent === 'function') {
        globalThis.dispatchEvent(new CustomEvent('terminal-insert-command', { detail: cmd }));
      }
    }, 100);
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Terminal Commands Reference Tree"
      subtitle="Visual command hierarchy for Kube Console CLI"
      icon={Terminal}
      iconColorClass="text-emerald-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
    >
      <div className="flex flex-col h-full gap-3">
        {/* Search bar & tree controls */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              placeholder="Filter command tree (e.g. get, describe, config, rollout)..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (e.target.value.trim().length > 0) {
                  expandAll();
                }
              }}
              className={classNames(
                "w-full pl-8 pr-3 py-1.5 rounded-lg text-xs font-medium border outline-none transition-colors",
                colorMode === 'dark'
                  ? "bg-slate-950 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-blue-500"
                  : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
              )}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={expandAll}
              className={classNames(
                "px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors",
                colorMode === 'dark'
                  ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                  : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
              )}
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className={classNames(
                "px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors",
                colorMode === 'dark'
                  ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                  : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
              )}
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Tree Container */}
        <div
          className={classNames(
            "flex-1 overflow-y-auto custom-scrollbar p-3 rounded-xl border font-mono text-xs",
            colorMode === 'dark' ? "bg-slate-950/60 border-slate-800" : "bg-slate-50/70 border-slate-200"
          )}
        >
          {filteredTree.length > 0 ? (
            filteredTree.map((node) => (
              <TreeNodeItem
                key={node.id}
                node={node}
                level={0}
                expandedNodes={expandedNodes}
                toggleExpand={toggleExpand}
                onSelectCommand={handleSelectCommand}
                colorMode={colorMode}
              />
            ))
          ) : (
            <div className="text-center py-10 text-slate-500">
              <Terminal size={32} className="mx-auto mb-2 opacity-30" />
              <p className="text-xs font-sans font-medium">No matching CLI commands found</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
