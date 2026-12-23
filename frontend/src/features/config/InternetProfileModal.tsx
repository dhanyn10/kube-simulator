import React, { useMemo } from 'react';
import { ArrowDownLeft, ExternalLink, Globe, X } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { classNames } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import { useInternetProfileModal } from './useInternetProfileModal';
import { isInternetConnectionRed } from './internetConfigHelpers';
import { useFlowStore } from '@/store/useFlowStore';
import { InternetProfileGallery } from './InternetProfileGallery';
import {
  TrafficProfileSimulationControls,
  type TrafficProfileSimulationActions,
} from './TrafficProfileSimulationControls';
import {
  InternetProfileCustomView,
  InternetProfileDetailsView,
} from './InternetProfileDetailViews';

interface InternetProfileModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly detached?: boolean;
  readonly onAttach?: () => void;
  readonly onDetach?: () => void;
  readonly simulationActions?: TrafficProfileSimulationActions;
}

/**
 * Modal for selecting/editing traffic connection profiles for the Internet card
 * ("Explore More" for profile templates). Supports attached (dialog) and detached
 * (standalone window) presentation modes.
 */
export const InternetProfileModal: React.FC<InternetProfileModalProps> = ({
  isOpen,
  onClose,
  selectedNode,
  performUpdate,
  detached = false,
  onAttach,
  onDetach,
  simulationActions,
}) => {
  const currentHourIndex = selectedNode?.data?.currentHourIndex;
  const currentMinuteIndex = selectedNode?.data?.currentMinuteIndex;

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const pauseSimulation = useFlowStore((state) => state.pauseSimulation);
  const stopSimulation = useFlowStore((state) => state.stopSimulation);
  const setInternetProfileModalOpen = useFlowStore((state) => state.setInternetProfileModalOpen);
  const setInternetProfileModalDetached = useFlowStore((state) => state.setInternetProfileModalDetached);
  const setInternetProfileTargetId = useFlowStore((state) => state.setInternetProfileTargetId);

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
  } = useInternetProfileModal(isOpen || detached, selectedNode, performUpdate, onClose);

  const isDark = colorMode === 'dark';
  const handlePauseSimulation = simulationActions?.pauseSimulation ?? pauseSimulation;
  const handleStopSimulation = simulationActions?.stopSimulation ?? stopSimulation;

  const handleDetach = () => {
    if (selectedNode?.id) {
      setInternetProfileTargetId(String(selectedNode.id));
    }
    setInternetProfileModalOpen(true);
    setInternetProfileModalDetached(true);
    const restoreAttached = () => {
      const store = useFlowStore.getState();
      store.setInternetProfileModalDetached(false);
      if (onDetach) {
        store.setInternetProfileModalOpen(false);
        store.setInternetProfileTargetId(null);
      }
    };
    void getBackendGateway().openTrafficProfileWindow().then((opened) => {
      if (opened) {
        onDetach?.();
        return;
      }
      restoreAttached();
    }).catch(restoreAttached);
  };

  const content = (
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
          onPauseSimulation={handlePauseSimulation}
          onStopSimulation={handleStopSimulation}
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
  );

  if (detached) {
    return (
      <div
        data-testid="traffic-profile-modal-detached"
        className={classNames(
          'flex flex-col h-screen w-screen overflow-hidden select-none font-sans',
          isDark ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-800'
        )}
      >
        <header
          style={{ '--wails-draggable': 'drag' } as React.CSSProperties}
          className={classNames(
            'h-9 px-3 flex items-center justify-between border-b shrink-0 text-xs font-semibold select-none',
            isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
          )}
        >
          <span className="flex items-center gap-1.5 font-bold tracking-tight text-[11px] uppercase text-blue-500">
            <Globe size={13} />
            Traffic Profile
          </span>
          <div style={{ '--wails-draggable': 'none' } as React.CSSProperties} className="flex items-center gap-2">
            <TrafficProfileSimulationControls colorMode={colorMode} actions={simulationActions} />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onAttach}
                data-testid="attach-traffic-profile-btn"
                title="Attach to Main Window"
                aria-label="Attach to Main Window"
                className={classNames(
                  'px-2 py-1 rounded flex items-center gap-1 text-[11px] font-medium transition-colors',
                  isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                )}
              >
                <ArrowDownLeft size={13} />
                <span>Attach</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                data-testid="close-traffic-profile-window-btn"
                title="Close Traffic Profile"
                aria-label="Close Traffic Profile"
                className={classNames(
                  'p-1 rounded transition-colors text-slate-400 hover:text-rose-500',
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                )}
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-5 custom-scrollbar">
          <div className="max-w-4xl mx-auto">{content}</div>
        </main>
      </div>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Traffic Profile"
      subtitle="24-Hour Connection Simulation Profile Templates (00:00 - 23:00)"
      icon={Globe}
      iconColorClass="text-blue-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
      headerExtra={(
        <div className="flex items-center gap-2">
          <TrafficProfileSimulationControls colorMode={colorMode} actions={simulationActions} />
          <button
            type="button"
            data-testid="traffic-profile-detach-btn"
            onClick={handleDetach}
            title="Detach Traffic Profile Window"
            aria-label="Detach Traffic Profile Window"
            className="px-2 py-1 rounded-md border border-blue-500/40 text-blue-500 hover:bg-blue-500/10 text-[10px] font-bold flex items-center gap-1 transition-colors"
          >
            <ExternalLink size={12} />
            <span>Detach</span>
          </button>
        </div>
      )}
    >
      {content}
    </Modal>
  );
};
