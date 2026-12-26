import React, { useState, useMemo, useRef, useCallback } from 'react';
import { CheckCircle } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { useOutsideContextMenu } from '@/hooks/useOutsideContextMenu';
import { useContextMenuPosition } from '@/hooks/contextMenuUtils';
import {
  WORKER_PRESETS,
  WorkerNodePreset,
  calculateClusterBudget,
  getLocalHardwareSpecs,
} from '@/features/monitoring/workerBudgetHelpers';
import {
  WorkerBudgetHeader,
  WorkerBudgetStatsBanner,
  WorkerPresetSelector,
  WorkerScaleSlider,
  WorkerCapacityCards,
  WorkerBudgetNoticeBanner,
} from './workerBudgetModalParts';
import { WorkerBudgetContextMenu } from './WorkerBudgetContextMenu';

interface WorkerBudgetModalProps {
  readonly isOpen?: boolean;
  readonly onClose?: () => void;
}

/**
 * Worker budget modal: shows cluster worker resources vs active canvas workload demand
 * and provides budget controls/actions (opens via store or props).
 */
export const WorkerBudgetModal: React.FC<WorkerBudgetModalProps> = ({
  isOpen: propIsOpen,
  onClose: propOnClose,
}) => {
  const storeIsOpen = useFlowStore((state) => state.isWorkerBudgetModalOpen);
  const setStoreIsOpen = useFlowStore((state) => state.setWorkerBudgetModalOpen);
  const clusterWorkerCount = useFlowStore((state) => state.clusterWorkerCount ?? 3);
  const setClusterWorkerCount = useFlowStore((state) => state.setClusterWorkerCount);
  const colorMode = useFlowStore((state) => state.colorMode);
  const toggleColorMode = useFlowStore((state) => state.toggleColorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const addLog = useFlowStore((state) => state.addLog);

  const isOpen = propIsOpen ?? storeIsOpen;
  const isDark = colorMode === 'dark';

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const position = useContextMenuPosition(contextMenu?.x ?? 0, contextMenu?.y ?? 0, contextMenuRef);

  useOutsideContextMenu(contextMenuRef, Boolean(contextMenu), closeContextMenu);

  const [workerCount, setWorkerCount] = useState<number>(clusterWorkerCount);
  const [selectedPreset, setSelectedPreset] = useState<WorkerNodePreset>(WORKER_PRESETS[1]);

  React.useEffect(() => {
    if (isOpen) {
      setWorkerCount(clusterWorkerCount);
    }
  }, [isOpen, clusterWorkerCount]);

  const budget = useMemo(() => {
    return calculateClusterBudget({
      workerCount,
      vCpuPerWorker: selectedPreset.vCpu,
      memoryGbPerWorker: selectedPreset.memoryGb,
      nodes,
      localHardware: getLocalHardwareSpecs(),
    });
  }, [workerCount, selectedPreset, nodes]);

  const handleClose = useCallback(() => {
    setContextMenu(null);
    if (propOnClose) propOnClose();
    setStoreIsOpen(false);
  }, [propOnClose, setStoreIsOpen]);

  React.useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    if (isOpen) {
      globalThis.addEventListener('keydown', handleEsc);
    }
    return () => globalThis.removeEventListener('keydown', handleEsc);
  }, [isOpen, handleClose]);

  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ x: event.clientX, y: event.clientY });
  };

  const handleApply = () => {
    setClusterWorkerCount(workerCount);
    addLog(
      'info',
      `[Cluster Scaling] Worker nodes updated to ${workerCount} nodes (${budget.totalClusterCpu} vCPUs, ${budget.totalClusterMemoryGb} GB RAM total).`,
      'Cluster'
    );
    handleClose();
  };

  if (!isOpen) return null;

  return (
    <div
      onContextMenu={handleContextMenu}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        data-testid="worker-budget-modal"
        className={classNames(
          "modal-container animate-in fade-in zoom-in duration-200 w-full max-w-3xl h-[80vh]",
          isDark ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
        )}
      >
        <WorkerBudgetHeader isDark={isDark} onClose={handleClose} />

        <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
          <WorkerBudgetStatsBanner
            isDark={isDark}
            localCores={budget.localHardware.cpuCores}
            localMem={budget.localHardware.memoryGb}
            demandCpu={budget.canvasDemands.cpuReqCores}
            demandMem={budget.canvasDemands.memReqGb}
            statusLevel={budget.statusLevel}
          />

          <WorkerPresetSelector
            isDark={isDark}
            selectedPreset={selectedPreset.id}
            onSelect={setSelectedPreset}
          />

          <WorkerScaleSlider
            isDark={isDark}
            workerCount={workerCount}
            onChange={setWorkerCount}
          />

          <WorkerCapacityCards
            isDark={isDark}
            totalCpu={budget.totalClusterCpu}
            totalMem={budget.totalClusterMemoryGb}
            maxPods={budget.maxPodsCapacity}
            cpuPercent={budget.cpuUsagePercentOfLocal}
            memPercent={budget.memUsagePercentOfLocal}
            isOverloaded={budget.isLocalOverloaded}
            isPodCapacityExceeded={budget.isPodCapacityExceeded}
            capacitySubtitle={budget.capacitySubtitle}
          />

          <WorkerBudgetNoticeBanner
            isOverloaded={budget.isLocalOverloaded}
            isWorkloadDeficit={budget.isWorkloadDeficit}
            totalCpu={budget.totalClusterCpu}
            totalMem={budget.totalClusterMemoryGb}
            hostCpu={budget.localHardware.cpuCores}
            hostMem={budget.localHardware.memoryGb}
          />
        </div>

        <div className={classNames("p-4 border-t flex items-center justify-end gap-2.5", isDark ? "border-slate-800 bg-slate-950/40" : "border-slate-200 bg-slate-50")}>
          <button
            type="button"
            data-testid="worker-budget-cancel-btn"
            onClick={handleClose}
            className={classNames("px-4 py-2 rounded-xl text-xs font-bold border transition-colors", isDark ? "border-slate-800 hover:bg-slate-800 text-slate-300" : "border-slate-200 hover:bg-slate-100 text-slate-700")}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="worker-budget-apply-btn"
            onClick={handleApply}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition-colors flex items-center gap-1.5"
          >
            <CheckCircle size={14} />
            Apply Cluster Configuration
          </button>
        </div>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <WorkerBudgetContextMenu
          isDark={isDark}
          menuRef={contextMenuRef}
          position={position}
          onToggleTheme={() => {
            toggleColorMode();
            setContextMenu(null);
          }}
          onClose={() => {
            setContextMenu(null);
            handleClose();
          }}
        />
      )}
    </div>
  );
};
