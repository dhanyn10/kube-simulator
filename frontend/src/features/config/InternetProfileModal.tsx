import React, { useMemo } from 'react';
import { Globe } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { useInternetProfileModal } from './useInternetProfileModal';
import { isInternetConnectionRed } from './internetConfigHelpers';
import { useFlowStore } from '@/store/useFlowStore';
import { InternetProfileGallery } from './InternetProfileGallery';
import {
  InternetProfileCustomView,
  InternetProfileDetailsView,
} from './InternetProfileDetailViews';

interface InternetProfileModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Modal for selecting/editing internet connection profiles for the Internet card
 * ("Explore More" for profile templates).
 *
 * @param props - `InternetProfileModalProps` (isOpen, onClose, selectedNode, performUpdate).
 * @returns Modal JSX.
 */
export const InternetProfileModal: React.FC<InternetProfileModalProps> = ({
  isOpen,
  onClose,
  selectedNode,
  performUpdate
}) => {
  const cardName = selectedNode?.data?.label || 'Internet';

  const currentHourIndex = selectedNode?.data?.currentHourIndex;
  const currentMinuteIndex = selectedNode?.data?.currentMinuteIndex;

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const pauseSimulation = useFlowStore((state) => state.pauseSimulation);
  const stopSimulation = useFlowStore((state) => state.stopSimulation);

  const isRed = useMemo(
    () => isInternetConnectionRed(selectedNode?.id ?? '', edges, nodes, activeSimulationEdges),
    [selectedNode?.id, edges, nodes, activeSimulationEdges]
  );

  const {
    colorMode,
    profiles,
    activeProfileName,
    viewMode,
    setViewMode,
    detailProfile,
    handleApplyProfile,
    handleOpenDetails,
    handleUpdateDetailPoint,
    handleSetDetailProfileObj,
    handleUpdateDetailName,
    handleSaveAndApplyDetailProfile,
    handleSaveCustomProfile,
    handleDeleteProfile,
    newProfileName,
    setNewProfileName,
    customHourlyValues,
    setCustomHourlyValues,
    handleStartCustomProfile,
    handleRandomizeCustomValues,
    handleUpdateCustomPoint,
    autoSaveStatus,
    handleManualAutoSave
  } = useInternetProfileModal(isOpen, selectedNode, performUpdate, onClose);

  const isDark = colorMode === 'dark';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={cardName}
      subtitle="24-Hour Connection Simulation Profile Templates (00:00 - 23:00)"
      icon={Globe}
      iconColorClass="text-blue-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
    >
      <div className="space-y-5">
        {viewMode === 'grid' && (
          <InternetProfileGallery
            profiles={profiles}
            activeProfileName={activeProfileName}
            colorMode={colorMode}
            isDark={isDark}
            currentHourIndex={currentHourIndex}
            currentMinuteIndex={currentMinuteIndex}
            isRed={isRed}
            isSimulating={isSimulating}
            onApplyProfile={handleApplyProfile}
            onOpenDetails={handleOpenDetails}
            onDeleteProfile={handleDeleteProfile}
            onStartCustomProfile={handleStartCustomProfile}
            onPauseSimulation={pauseSimulation}
            onStopSimulation={stopSimulation}
          />
        )}

        {/* Detailed Full Profile View */}
        {viewMode === 'details' && (
          <InternetProfileDetailsView
            detailProfile={detailProfile}
            activeProfileName={activeProfileName}
            autoSaveStatus={autoSaveStatus}
            colorMode={colorMode}
            currentHourIndex={currentHourIndex}
            currentMinuteIndex={currentMinuteIndex}
            isRed={isRed}
            onBack={() => setViewMode('grid')}
            onManualAutoSave={handleManualAutoSave}
            onSaveAndApply={handleSaveAndApplyDetailProfile}
            onUpdatePoint={handleUpdateDetailPoint}
            onUpdateProfile={handleSetDetailProfileObj}
            onUpdateName={handleUpdateDetailName}
          />
        )}

        {/* Custom Graphical Profile Creation Screen */}
        {viewMode === 'custom' && (
          <InternetProfileCustomView
            newProfileName={newProfileName}
            customHourlyValues={customHourlyValues}
            colorMode={colorMode}
            currentHourIndex={currentHourIndex}
            isRed={isRed}
            onBack={() => setViewMode('grid')}
            onRandomize={handleRandomizeCustomValues}
            onSave={handleSaveCustomProfile}
            onUpdatePoint={handleUpdateCustomPoint}
            onSetCustomHourlyValues={setCustomHourlyValues}
            onSetNewProfileName={setNewProfileName}
          />
        )}
      </div>
    </Modal>
  );
};
