import { getPodBadgeVisibility } from './nodeBadgeHelpers';
import { getAssignedWorker, WORKER_NODES } from '@/features/simulation/workerNodeHelpers';
import { classNames } from '@/lib/utils';

interface NodePodBadgesProps {
  data: any;
  nodeId?: string;
}

/**
 * Badge row for Pod cards (runtime, webserver, assigned worker); returns null when none apply.
 */
export const NodePodBadges = ({ data, nodeId }: NodePodBadgesProps) => {
  const { showRuntime, showWebserver, showNodeBadge, hasAnyBadge } = getPodBadgeVisibility(data);

  if (!hasAnyBadge) return null;

  const assignedWorker = getAssignedWorker(data, nodeId);
  const workerInfo = WORKER_NODES[assignedWorker];

  return (
    <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full overflow-hidden">
      {showNodeBadge && (
        <span
          className={classNames(
            'min-w-0 max-w-full truncate text-[8px] badge-chip uppercase font-bold tracking-wider whitespace-nowrap inline-flex items-center gap-1',
            workerInfo.badgeBg,
            workerInfo.badgeText,
            workerInfo.badgeBorder
          )}
          title={`Worker Node: ${workerInfo.name} (${workerInfo.ip})`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
          {workerInfo.name}
        </span>
      )}
      {showRuntime && (
        <span className="min-w-0 max-w-full truncate text-[7px] px-1 bg-blue-500/10 text-blue-400 rounded border border-blue-500/20 uppercase font-bold whitespace-nowrap">
          {data.runtime}
        </span>
      )}
      {showWebserver && (
        <span className="min-w-0 max-w-full truncate text-[7px] px-1 bg-amber-500/10 text-amber-400 rounded border border-amber-500/20 uppercase font-bold whitespace-nowrap">
          {data.webserver}
        </span>
      )}
    </div>
  );
};
