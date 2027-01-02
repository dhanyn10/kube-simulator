import { useCallback, useMemo, useState } from 'react';
import { Network, Sparkles } from 'lucide-react';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { getBackendGateway } from '@/gateway';
import { InternetProfileModal } from './InternetProfileModal';
import { useFlowStore } from '@/store/useFlowStore';
import { isDetachedRightWindow, useSidebarSync } from '@/hooks/useSidebarSync';
import { useNodeRuntime } from '@/hooks/useNodeRuntime';
import { setNodeRuntime } from '@/domain/k8s/simulationRuntimeStore';
import {
  calculateMaxTrafficRange,
  generateTrafficRulerTicks,
  isInternetConnectionRed
} from './internetConfigHelpers';
import { ReadOnlyProfileChart } from './ReadOnlyProfileChart';
import { InternetTrafficControls } from './InternetTrafficControls';

interface InternetConfigProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly toggleVisibility: (field: string) => void;
}

/**
 * Config panel for the Internet card: traffic settings, profile selection, and actions
 * (e.g. "Explore More" → InternetProfileModal in the main window).
 *
 * @param props - `InternetConfigProps` (selectedNode, performUpdate, toggleVisibility).
 * @returns Internet config JSX.
 */
export const InternetConfig = ({ selectedNode, performUpdate, toggleVisibility }: InternetConfigProps) => {
  const data = selectedNode.data;
  const runtime = useNodeRuntime(selectedNode.id);
  const currentTraffic = Math.max(1, data.traffic || 1);
  const activeProfile = data.connectionProfile;
  const currentHourIndex = runtime?.currentHourIndex ?? data.currentHourIndex;
  const currentMinuteIndex = runtime?.currentMinuteIndex ?? data.currentMinuteIndex;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isDetached = isDetachedRightWindow();
  const { broadcastModalRequest } = useSidebarSync();

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const isInternetProfileModalDetached = useFlowStore((state) => state.isInternetProfileModalDetached);
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';

  // Determine if internet connection is disconnected / has error / missing outgoing edge
  const isRed = useMemo(() => {
    return isInternetConnectionRed(selectedNode.id, edges, nodes, activeSimulationEdges);
  }, [selectedNode.id, edges, nodes, activeSimulationEdges]);

  // Calculate dynamic maxRange based on current traffic
  const maxRange = useMemo(() => {
    return calculateMaxTrafficRange(currentTraffic);
  }, [currentTraffic]);

  const handleSliderChange = useCallback((newVal: number) => {
    const val = Math.max(1, newVal);
    performUpdate({ traffic: val });
  }, [performUpdate]);

  const handleSeekMinute = useCallback((targetMinute: number) => {
    const hourIdx = Math.floor(targetMinute / 60);
    setNodeRuntime(selectedNode.id, {
      currentMinuteIndex: targetMinute,
      currentHourIndex: hourIdx,
    });
    performUpdate({
      currentMinuteIndex: targetMinute,
      currentHourIndex: hourIdx
    });
  }, [performUpdate, selectedNode.id]);

  // "Explore More" opens the Traffic Profile modal detached by default, and
  // falls back to the attached dialog if the detached window cannot open.
  const handleExploreMore = useCallback(() => {
    if (isDetached) {
      broadcastModalRequest('INTERNET_PROFILE_MODAL', selectedNode.id);
      return;
    }

    const store = useFlowStore.getState();
    if (selectedNode?.id) {
      store.setInternetProfileTargetId(String(selectedNode.id));
    }
    store.setInternetProfileModalOpen(true);
    store.setInternetProfileModalDetached(true);

    const restoreAttached = () => {
      const current = useFlowStore.getState();
      current.setInternetProfileModalDetached(false);
      current.setInternetProfileModalOpen(false);
      current.setInternetProfileTargetId(null);
      setIsModalOpen(true);
    };

    void getBackendGateway().openTrafficProfileWindow().then((opened) => {
      if (!opened) restoreAttached();
    }).catch(restoreAttached);
  }, [isDetached, selectedNode]);

  const rulerTicks = useMemo(() => {
    return generateTrafficRulerTicks(maxRange);
  }, [maxRange]);

  return (
    <div className="space-y-4">
      {/* Small floating right-aligned Explore More button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleExploreMore}
          className="py-1 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Sparkles size={12} />
          <span>Explore More</span>
        </button>
      </div>

      {/* Data Traffic Section */}
      <ConfigSection
        title="Data Traffic"
        icon={Network}
        isVisible={data.displaySettings?.traffic}
        onToggle={() => toggleVisibility('traffic')}
      >
        <div className="px-1 py-2 space-y-2">
          {activeProfile ? (
            <ReadOnlyProfileChart
              profile={activeProfile}
              currentHourIndex={currentHourIndex}
              currentMinuteIndex={currentMinuteIndex}
              isRed={isRed}
              onSeekMinute={handleSeekMinute}
            />
          ) : (
            <InternetTrafficControls
              currentTraffic={currentTraffic}
              maxRange={maxRange}
              rulerTicks={rulerTicks}
              isDark={isDark}
              onSliderChange={handleSliderChange}
            />
          )}
        </div>
      </ConfigSection>

      {/* Modal for Internet Connection Profile (Traffic + Weight) */}
      <InternetProfileModal
        isOpen={!isDetached && isModalOpen && !isInternetProfileModalDetached}
        onClose={() => setIsModalOpen(false)}
        onDetach={() => setIsModalOpen(false)}
        selectedNode={selectedNode}
        performUpdate={performUpdate}
      />
    </div>
  );
};
