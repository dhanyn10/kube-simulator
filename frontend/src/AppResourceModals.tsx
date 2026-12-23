import { lazy, Suspense } from 'react';
import { useFlowStore } from '@/store';
import type { K8sResourceType } from '@/types';
import { InternetProfileModal } from '@/features/config';
import { LogToast } from '@/features/monitoring/LogToast';
import { TerminalPanel } from '@/features/terminal/TerminalPanel';

const LazyKubeIAMModal = lazy(() =>
  import('@/features/iam/KubeIAMModal').then((module) => ({ default: module.KubeIAMModal }))
);
const LazyWorkerBudgetModal = lazy(() =>
  import('@/features/modals/WorkerBudgetModal').then((module) => ({ default: module.WorkerBudgetModal }))
);
const LazyAttachedResourceOverviewModal = lazy(() =>
  import('@/features/modals/AttachedResourceOverviewModal').then((module) => ({
    default: module.AttachedResourceOverviewModal,
  }))
);
const LazyTerminalCommandTreeModal = lazy(() =>
  import('@/features/modals/TerminalCommandTreeModal').then((module) => ({
    default: module.TerminalCommandTreeModal,
  }))
);
const LazyResourceManager = lazy(() =>
  import('@/features/modals/ResourceManager').then((module) => ({ default: module.ResourceManager }))
);
const LazyLogModal = lazy(() =>
  import('@/features/modals/LogModal').then((module) => ({ default: module.LogModal }))
);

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

  const isKubeIamOpen = useFlowStore((state) => state.isKubeIamModalOpen);
  const isWorkerBudgetOpen = useFlowStore((state) => state.isWorkerBudgetModalOpen);
  const isTerminalCommandTreeOpen = useFlowStore((state) => state.isTerminalCommandTreeModalOpen);
  const isLogModalOpen = useFlowStore((state) => state.isLogModalOpen);
  const isInternetProfileDetached = useFlowStore((state) => state.isInternetProfileModalDetached);

  return (
    <>
      {isKubeIamOpen && (
        <Suspense fallback={null}>
          <LazyKubeIAMModal />
        </Suspense>
      )}
      {isWorkerBudgetOpen && (
        <Suspense fallback={null}>
          <LazyWorkerBudgetModal />
        </Suspense>
      )}

      <InternetProfileModal
        isOpen={isInternetProfileModalOpen && !isInternetProfileDetached}
        onClose={() => {
          useFlowStore.getState().setInternetProfileModalOpen(false);
          useFlowStore.getState().setInternetProfileModalDetached(false);
          useFlowStore.getState().setInternetProfileTargetId(null);
        }}
        selectedNode={internetProfileNode}
        performUpdate={(updates: any) => {
          const id = useFlowStore.getState().internetProfileTargetId;
          if (id) useFlowStore.getState().updateNodeData(id, updates);
        }}
      />

      {activeOverviewModal !== null && (
        <Suspense fallback={null}>
          <LazyAttachedResourceOverviewModal
            type={activeOverviewModal}
            onClose={() => setActiveOverviewModal(null)}
          />
        </Suspense>
      )}

      {isTerminalCommandTreeOpen && (
        <Suspense fallback={null}>
          <LazyTerminalCommandTreeModal />
        </Suspense>
      )}

      {(isProjectOpen || isResourceManagerOpen) && (
        <Suspense fallback={null}>
          <LazyResourceManager
            isOpen
            targetImage={resourceManagerTargetImage}
            onClose={() => {
              setIsProjectOpen(false);
              setResourceManagerOpen(false);
            }}
          />
        </Suspense>
      )}

      <LogToast />
      {isLogModalOpen && (
        <Suspense fallback={null}>
          <LazyLogModal />
        </Suspense>
      )}
      {!isTerminalDetached && <TerminalPanel syncActions={terminalSync} />}
    </>
  );
}
