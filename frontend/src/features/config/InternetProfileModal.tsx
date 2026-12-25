import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ExternalLink, Globe, X } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { classNames } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import { useInternetProfileModal } from './useInternetProfileModal';
import { isInternetConnectionRed } from './internetConfigHelpers';
import { useFlowStore } from '@/store/useFlowStore';
import { useProfileSimulationClock } from '@/hooks/useProfileSimulationClock';
import { InternetProfileGallery } from './InternetProfileGallery';
import { TrafficProfileSimulationControls } from './TrafficProfileSimulationControls';
import {
  InternetProfileCustomView,
  InternetProfileDetailsView,
} from './InternetProfileDetailViews';
import { InternetProfileSidebar, type InternetProfileTab } from './InternetProfileSidebar';
import { InternetProfileWeightPanel } from './InternetProfileWeightPanel';

interface InternetProfileModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly detached?: boolean;
  readonly onAttach?: () => void;
  readonly onDetach?: () => void;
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
  onDetach
}) => {
  const { currentHourIndex, currentMinuteIndex, currentTraffic } = useProfileSimulationClock(
    detached,
    selectedNode,
  );

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isPaused = useFlowStore((state) => state.isPaused);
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
    isDetailApplied,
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
  const [activeTab, setActiveTab] = useState<InternetProfileTab>('traffic');

  useEffect(() => {
    if (isOpen || detached) setActiveTab('traffic');
  }, [isOpen, detached]);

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

  const trafficContent = (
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
          isApplied={isDetailApplied}
          autoSaveStatus={autoSaveStatus}
          colorMode={colorMode}
          currentHourIndex={currentHourIndex}
          currentMinuteIndex={currentMinuteIndex}
          currentTraffic={currentTraffic}
          isSimulating={isSimulating}
          isPaused={isPaused}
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
          isSimulating={isSimulating}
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

  const content = (
    <div className="flex gap-4 min-h-[460px]">
      <InternetProfileSidebar activeTab={activeTab} onSelectTab={setActiveTab} isDark={isDark} />
      <div className="flex-1 min-w-0">
        {activeTab === 'traffic' ? (
          trafficContent
        ) : (
          <InternetProfileWeightPanel
            isOpen={isOpen || detached}
            selectedNode={selectedNode}
            performUpdate={performUpdate}
          />
        )}
      </div>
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
          <span className="flex items-center gap-1.5 font-bold tracking-tight text-[11px] uppercase text-blue-500 shrink-0">
            <Globe size={13} />
            Internet Connection Profile
          </span>
          <TrafficProfileSimulationControls detached />
          <div style={{ '--wails-draggable': 'none' } as React.CSSProperties} className="flex items-center gap-1">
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
              title="Close Internet Connection Profile"
              aria-label="Close Internet Connection Profile"
              className={classNames(
                'p-1 rounded transition-colors text-slate-400 hover:text-rose-500',
                isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
              )}
            >
              <X size={14} />
            </button>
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
      title="Internet Connection Profile"
      subtitle="24-Hour Connection Simulation Profile Templates (00:00 - 23:00)"
      icon={Globe}
      iconColorClass="text-blue-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
      headerExtra={(
        <>
          <TrafficProfileSimulationControls detached={false} />
          <button
            type="button"
            data-testid="traffic-profile-detach-btn"
            onClick={handleDetach}
            title="Detach Internet Connection Profile Window"
            aria-label="Detach Internet Connection Profile Window"
            className="px-2 py-1 rounded-md border border-blue-500/40 text-blue-500 hover:bg-blue-500/10 text-[10px] font-bold flex items-center gap-1 transition-colors"
          >
            <ExternalLink size={12} />
            <span>Detach</span>
          </button>
        </>
      )}
    >
      {content}
    </Modal>
  );
};
