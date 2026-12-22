import type { ReactNode } from 'react';
import { Settings, MousePointer2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { NodeConfig } from '@/features/config/NodeConfig';
import { EdgeConfig } from '@/features/config/EdgeConfig';

interface SettingsPanelProps {
  selectedNode: any;
  selectedEdge: any;
  isElementSelected: boolean;
  colorMode: 'dark' | 'light';
}

/**
 * Right-sidebar "Settings" view: renders `EdgeConfig` when an edge is selected,
 * `NodeConfig` when a node is selected, or the placeholder text when neither.
 *
 * @param props - `SettingsPanelProps` (selectedNode, selectedEdge, isElementSelected, colorMode).
 * @returns Settings panel JSX.
 */
export const SettingsPanel = ({ selectedNode, selectedEdge, isElementSelected, colorMode }: SettingsPanelProps) => {
  let elementConfig: ReactNode | null = null;
  if (selectedEdge) {
    elementConfig = <EdgeConfig selectedEdge={selectedEdge} />;
  } else if (selectedNode) {
    elementConfig = <NodeConfig selectedNode={selectedNode} />;
  }
  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      {isElementSelected ? (
        <>
          {/* Element Header */}
          <div className="flex items-center gap-3 pb-2 border-b border-slate-800/50">
            <div className={classNames(
              "p-2 rounded-lg",
              colorMode === 'dark' ? "bg-slate-800 text-blue-400" : "bg-slate-100 text-blue-600"
            )}>
              <Settings size={16} />
            </div>
            <div>
              <h3 className="text-eyebrow">
                {selectedEdge ? 'Edge' : selectedNode?.type} Config
              </h3>
              <p className="text-[9px] text-slate-500 font-medium">Modify element properties</p>
            </div>
          </div>

          {/* Main Config Panel */}
          <div className={classNames(
            "right-sidebar-card min-h-[300px] overflow-visible",
            colorMode === 'dark' ? "bg-slate-950/30 border-slate-800/50" : "bg-slate-50/50 border-slate-100"
          )}>
            {elementConfig}
          </div>

        </>
      ) : (
        <div className="h-full flex flex-col items-center justify-center text-center space-y-4 pt-12 opacity-50">
          <MousePointer2 size={48} className="text-slate-500" />
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Settings</p>
            <p className="text-[9px] text-slate-500 max-w-[180px]">Select an element on the canvas to view and modify its properties.</p>
          </div>
        </div>
      )}
    </div>
  );
};
