import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Globe, ExternalLink } from 'lucide-react';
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
import { InternetProfileTrafficWeightInclude } from './InternetProfileTrafficWeightInclude';
import { InternetProfileCombinePanel } from './InternetProfileCombinePanel';
import { TrafficProfileDetachedActions } from './TrafficProfileDetachedActions';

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
    detailNameError,
    customNameError,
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
    handleManualAutoSave,
    actionError,
    setActionError
  } = useInternetProfileModal(isOpen || detached, selectedNode, performUpdate, onClose);

  const isDark = colorMode === 'dark';
  const [activeTab, setActiveTab] = useState<InternetProfileTab>('traffic');
  const [hasUnsavedWeightDraft, setHasUnsavedWeightDraft] = useState(false);

  const handleWeightDraftChange = useCallback((hasDraft: boolean) => {
    setHasUnsavedWeightDraft(hasDraft);
  }, []);

  useEffect(() => {
    if (isOpen || detached) setActiveTab('traffic');
  }, [isOpen, detached]);

  const confirmDiscardWeightDraft = useCallback((): boolean => {
    if (!hasUnsavedWeightDraft) return true;
    return globalThis.confirm('Discard unsaved weight profile draft?');
  }, [hasUnsavedWeightDraft]);

  const handleRequestClose = useCallback(() => {
    if (!confirmDiscardWeightDraft()) return;
    onClose();
  }, [confirmDiscardWeightDraft, onClose]);

  const handleRequestAttach = useCallback(() => {
    if (!confirmDiscardWeightDraft()) return;
    onAttach?.();
  }, [confirmDiscardWeightDraft, onAttach]);

  const handleDetach = () => {
    if (!confirmDiscardWeightDraft()) return;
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
      <InternetProfileTrafficWeightInclude
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        isDark={isDark}
        isSimulating={isSimulating}
      />
      {viewMode === 'grid' && actionError && (
        <div
          data-testid="traffic-profile-action-error"
          role="alert"
          className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-[11px] font-bold text-rose-400"
        >
          {actionError}
        </div>
      )}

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
          nameError={detailNameError}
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
          nameError={customNameError}
          saveError={actionError}
          customHourlyValues={customHourlyValues}
          colorMode={colorMode}
          currentHourIndex={currentHourIndex}
          isRed={isRed}
          isSimulating={isSimulating}
          onBack={() => {
            setActionError('');
            setViewMode('grid');
          }}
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
        {activeTab === 'traffic' && trafficContent}
        <div
          data-testid="internet-profile-weight-section"
          style={{ display: activeTab === 'weight' ? undefined : 'none' }}
          aria-hidden={activeTab !== 'weight'}
        >
          <InternetProfileWeightPanel
            isOpen={isOpen || detached}
            selectedNode={selectedNode}
            performUpdate={performUpdate}
            onDraftChange={handleWeightDraftChange}
          />
        </div>
        {activeTab === 'combine' && (
          <div data-testid="internet-profile-combine-section">
            <InternetProfileCombinePanel
              isOpen={isOpen || detached}
              selectedNode={selectedNode}
              performUpdate={performUpdate}
            />
          </div>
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
          <TrafficProfileDetachedActions
            isDark={isDark}
            onAttach={handleRequestAttach}
            onClose={handleRequestClose}
          />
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
      onClose={handleRequestClose}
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
