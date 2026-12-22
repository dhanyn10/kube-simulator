import { isAnyModalOverlayOpen } from '@/features/layout';
import { useFlowStore } from '@/store';
import type { AttachmentHandlers } from './useAttachmentHandlers';

interface AppOverlayFlagsParams {
  isFileBackstageOpen: boolean;
  isProjectOpen: boolean;
  isResourceManagerOpen: boolean;
  isScenarioOpen: boolean;
  isAboutDialogOpen: boolean;
  isSettingsOpen: boolean;
  isSaveModalOpen: boolean;
  isYamlOpen: boolean;
  attachmentHandlers: AttachmentHandlers;
  isTerminalDetached: boolean;
}

function buildOverlayFlags(
  state: {
    isFileBackstageOpen: boolean;
    isProjectOpen: boolean;
    isResourceManagerOpen: boolean;
    isScenarioOpen: boolean;
    isAboutDialogOpen: boolean;
    isSettingsOpen: boolean;
    isSaveModalOpen: boolean;
    isYamlOpen: boolean;
    roleModalTargetNode: unknown;
    configMapModalTargetNode: unknown;
    secretModalTargetNode: unknown;
    hpaModalTargetNode: unknown;
    vpaModalTargetNode: unknown;
    resourceLimitModalTargetNode: unknown;
    isTerminalOpen: boolean;
    isTerminalDetached: boolean;
    isMonitoringDashboardOpen: boolean;
    isLogModalOpen: boolean;
    isKubeIamWizardOpen: boolean;
    isTerminalCommandTreeModalOpen: boolean;
    isWorkerBudgetModalOpen: boolean;
  }
) {
  const base = {
    isFileBackstageOpen: state.isFileBackstageOpen,
    isProjectOpen: state.isProjectOpen || state.isResourceManagerOpen,
    isScenarioOpen: state.isScenarioOpen,
    isAboutDialogOpen: state.isAboutDialogOpen,
    isSettingsOpen: state.isSettingsOpen,
    isSaveModalOpen: state.isSaveModalOpen,
    isYamlOpen: state.isYamlOpen,
    roleModalTargetNode: state.roleModalTargetNode,
    configMapModalTargetNode: state.configMapModalTargetNode,
    secretModalTargetNode: state.secretModalTargetNode,
    hpaModalTargetNode: state.hpaModalTargetNode,
    vpaModalTargetNode: state.vpaModalTargetNode,
    resourceLimitModalTargetNode: state.resourceLimitModalTargetNode,
    isLogModalOpen: state.isLogModalOpen,
    isKubeIamWizardOpen: state.isKubeIamWizardOpen,
    isTerminalCommandTreeModalOpen: state.isTerminalCommandTreeModalOpen,
    isWorkerBudgetModalOpen: state.isWorkerBudgetModalOpen,
  };

  const isModalOverlayActive = isAnyModalOverlayOpen({
    ...base,
    isTerminalOpen: state.isTerminalOpen && !state.isTerminalDetached,
    isMonitoringDashboardOpen: state.isMonitoringDashboardOpen,
  });

  const isNavBlocked = isAnyModalOverlayOpen({
    ...base,
    isTerminalOpen: false,
    isMonitoringDashboardOpen: false,
  });

  return { isModalOverlayActive, isNavBlocked };
}

/** Computes the modal-overlay-visible and navigation-blocked flags for the canvas. */
export function useAppOverlayFlags(params: AppOverlayFlagsParams) {
  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  const isMonitoringDashboardOpen = useFlowStore((state) => state.isMonitoringOpen);
  const isLogModalOpen = useFlowStore((state) => state.isLogModalOpen);
  const isKubeIamWizardOpen = useFlowStore((state) => state.isKubeIamModalOpen);
  const isWorkerBudgetModalOpen = useFlowStore((state) => state.isWorkerBudgetModalOpen);
  const isTerminalCommandTreeModalOpen = useFlowStore((state) => state.isTerminalCommandTreeModalOpen);
  const { attachmentHandlers } = params;

  return buildOverlayFlags({
    isFileBackstageOpen: params.isFileBackstageOpen,
    isProjectOpen: params.isProjectOpen,
    isResourceManagerOpen: params.isResourceManagerOpen,
    isScenarioOpen: params.isScenarioOpen,
    isAboutDialogOpen: params.isAboutDialogOpen,
    isSettingsOpen: params.isSettingsOpen,
    isSaveModalOpen: params.isSaveModalOpen,
    isYamlOpen: params.isYamlOpen,
    roleModalTargetNode: attachmentHandlers.roleModalTargetNode,
    configMapModalTargetNode: attachmentHandlers.configMapModalTargetNode,
    secretModalTargetNode: attachmentHandlers.secretModalTargetNode,
    hpaModalTargetNode: attachmentHandlers.hpaModalTargetNode,
    vpaModalTargetNode: attachmentHandlers.vpaModalTargetNode,
    resourceLimitModalTargetNode: attachmentHandlers.resourceLimitModalTargetNode,
    isTerminalOpen,
    isTerminalDetached: params.isTerminalDetached,
    isMonitoringDashboardOpen,
    isLogModalOpen,
    isKubeIamWizardOpen,
    isTerminalCommandTreeModalOpen,
    isWorkerBudgetModalOpen,
  });
}
