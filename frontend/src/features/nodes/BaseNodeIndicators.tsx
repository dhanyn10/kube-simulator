import { classNames } from '@/lib/utils';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { getActiveBarClass, getSegmentClass } from './nodeProgressHelpers';

/**
 * Sub-component for rendering pod status indicators (dot, pinging, or pending).
 */
export const NodeStatusIndicator = ({ type, statusDotColor }: { type: string; statusDotColor: string }) => {
  if (type === 'Internet' || type === 'PVC') return null;
  return <div className={classNames("w-1.5 h-1.5 rounded-full", statusDotColor)}></div>;
};

/**
 * Sub-component for rendering replica progress indicator bars and mega-pod circular gauges.
 * Highlights the specific segment corresponding to `hoveredPodIndex` in blue when targeted
 * via terminal autocomplete or CLI command execution.
 *
 * @param props - Component parameters including node ID, replicas count, color mode, and hover state.
 */
export const ReplicaProgress = ({
  id,
  replicas,
  parentReplicas,
  showDashedProgress,
  colorMode: _colorMode,
  progressEmptyBgClass,
  isAutocompleteHovered,
  hoveredPodIndex,
  isPending,
  isCrashing,
  isReady: _isReady,
}: {
  id: string;
  replicas: number;
  parentReplicas?: number;
  showDashedProgress: boolean;
  colorMode: string;
  progressEmptyBgClass: string;
  isAutocompleteHovered?: boolean;
  hoveredPodIndex?: number | null;
  isPending?: boolean;
  isCrashing?: boolean;
  isReady?: boolean;
}) => {
  if (!showDashedProgress) return null;

  const isMega = getPodReplicaInfo({ replicas, parentReplicas, type: 'Pod' }).isMegaPod;

  const activeBarClass = getActiveBarClass(isCrashing, isPending);

  return (
    <div className={classNames("flex gap-0.5 w-full items-center pb-1", isMega ? "h-auto" : "h-1")}>
      {isMega ? (
        <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1 w-full py-2 px-1">
          {Array.from({ length: 100 }).map((_, i) => (
            <div
              key={`${id}-contrib-${i}`}
              className={classNames(
                "aspect-square rounded-[1px] transition-all",
                getSegmentClass({
                  index: i,
                  replicas,
                  progressEmptyBgClass,
                  isAutocompleteHovered,
                  hoveredPodIndex,
                  activeBarClass,
                })
              )}
              title={`Pod ${i + 1}`}
            />
          ))}
        </div>
      ) : (
        Array.from({ length: 10 }).map((_, i) => (
          <div
            key={`${id}-progress-${i}`}
            className={classNames(
              "flex-1 h-1 rounded-sm transition-all",
              getSegmentClass({
                index: i,
                replicas,
                progressEmptyBgClass,
                isAutocompleteHovered,
                hoveredPodIndex,
                activeBarClass,
              })
            )}
          />
        ))
      )}
    </div>
  );
};
