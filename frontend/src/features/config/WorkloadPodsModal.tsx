import React, { useState, useMemo, useCallback } from 'react';
import { Boxes } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { useFlowStore } from '@/store';
import {
  buildWorkloadPodList,
  resolveWorkloadController,
} from './workloadPodsModalHelpers';
import { ModalTabType, WorkloadSidebarMenu } from './WorkloadPodsModalSidebar';
import { WorkloadPodsListTab } from './WorkloadPodsListTab';
import { WorkloadSetupTab } from './WorkloadSetupTab';

export {
  getWorkloadTabClass,
  getPodBadgeCountClass,
} from './WorkloadPodsModalSidebar';

export interface WorkloadPodsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
}

/**
 * Modal listing pods of a workload (with stacked pods expansion) — shows controller name/replicas/type.
 */
export const WorkloadPodsModal: React.FC<WorkloadPodsModalProps> = ({
  isOpen,
  onClose,
  selectedNode,
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const clusterWorkerCount = useFlowStore((state) => state.clusterWorkerCount ?? 3);
  const isSimulating = useFlowStore((state) => state.isSimulating);

  const [activeTab, setActiveTab] = useState<ModalTabType>('pods');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const controller = useMemo(
    () => resolveWorkloadController(selectedNode, nodes),
    [selectedNode, nodes]
  );

  const podList = useMemo(
    () => buildWorkloadPodList(selectedNode, nodes, {}, clusterWorkerCount, isSimulating),
    [selectedNode, nodes, clusterWorkerCount, isSimulating]
  );

  const handleCopy = useCallback(async (text: string) => {
    if (globalThis.navigator?.clipboard?.writeText) {
      try {
        await globalThis.navigator.clipboard.writeText(text);
      } catch {
        // Ignore clipboard failure in mock or unsupported environment
      }
    }
    setCopiedName(text);
    setTimeout(() => setCopiedName(null), 2000);
  }, []);

  const handleOpenLogs = useCallback(() => {
    const { setTerminalOpen, setTerminalActiveTab, setTerminalSelectedResourceId } =
      useFlowStore.getState();
    setTerminalSelectedResourceId(controller.id);
    setTerminalActiveTab('logs');
    setTerminalOpen(true);
    onClose();
  }, [controller, onClose]);

  if (!isOpen || !controller) return null;

  const controllerLabel = controller.data?.label || controller.data?.baseName || 'Workload';
  const totalPods = podList.length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${controllerLabel} Workload Manager`}
      subtitle={`${totalPods} Replicas across worker nodes`}
      icon={Boxes}
      iconColorClass="text-blue-400"
      widthClass="w-full max-w-5xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
      disableScroll={true}
      compactHeader
    >
      <div className="flex h-[calc(100%+2rem)] -mx-4 -my-4 overflow-hidden">
        <WorkloadSidebarMenu
          activeTab={activeTab}
          onTabChange={setActiveTab}
          totalPods={totalPods}
          controllerLabel={controllerLabel}
          controllerType={controller.type}
          colorMode={colorMode}
        />

        {/* Right Active Panel */}
        <div className="flex-1 p-5 overflow-y-auto h-full custom-scrollbar">
          {activeTab === 'setup' ? (
            <WorkloadSetupTab
              controller={controller}
              colorMode={colorMode}
              onOpenLogs={handleOpenLogs}
            />
          ) : (
            <WorkloadPodsListTab
              pods={podList}
              colorMode={colorMode}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onCopy={handleCopy}
              copiedName={copiedName}
            />
          )}
        </div>
      </div>
    </Modal>
  );
};
