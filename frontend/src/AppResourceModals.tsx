import { useFlowStore } from '@/store';
import type { K8sResourceType } from '@/types';
import { InternetProfileModal } from '@/features/config';
import { TerminalPanel } from '@/features/terminal';
import { LogToast } from '@/features/monitoring';
import { KubeIAMModal } from '@/features/iam';
import {
  LogModal,
  WorkerBudgetModal,
  TerminalCommandTreeModal,
  AttachedResourceOverviewModal,
  ResourceManager,
} from '@/features/modals';

interface AppResourceModalsProps {
  isInternetProfileModalOpen: boolean;
  internetProfileNode: any;
  activeOverviewModal: K8sResourceType | null;
  setActiveOverviewModal: (type: K8sResourceType | null) => void;
  isProjectOpen: boolean;
  isResourceManagerOpen: boolean;
  resourceManagerTargetImage: string | null;
  setIsProjectOpen: (open: boolean) => void;
  setResourceManagerOpen: (open: boolean) => void;
  isTerminalDetached: boolean;
  terminalSync: any;
}

export function AppResourceModals(props: Readonly<AppResourceModalsProps>) {
  const {
    isInternetProfileModalOpen, internetProfileNode,
    activeOverviewModal, setActiveOverviewModal,
    isProjectOpen, isResourceManagerOpen, resourceManagerTargetImage,
    setIsProjectOpen, setResourceManagerOpen,
    isTerminalDetached, terminalSync,
  } = props;

  return (
    <>
      <KubeIAMModal />
      <WorkerBudgetModal />

      <InternetProfileModal
        isOpen={isInternetProfileModalOpen}
        onClose={() => {
          useFlowStore.getState().setInternetProfileModalOpen(false);
          useFlowStore.getState().setInternetProfileTargetId(null);
        }}
        selectedNode={internetProfileNode}
        performUpdate={(updates: any) => {
          const id = useFlowStore.getState().internetProfileTargetId;
          if (id) useFlowStore.getState().updateNodeData(id, updates);
        }}
      />

      <AttachedResourceOverviewModal
        type={activeOverviewModal}
        onClose={() => setActiveOverviewModal(null)}
      />

      <TerminalCommandTreeModal />

      <ResourceManager
        isOpen={isProjectOpen || isResourceManagerOpen}
        targetImage={resourceManagerTargetImage}
        onClose={() => {
          setIsProjectOpen(false);
          setResourceManagerOpen(false);
        }}
      />

      <LogToast />
      <LogModal />
      {!isTerminalDetached && <TerminalPanel syncActions={terminalSync} />}
    </>
  );
}
