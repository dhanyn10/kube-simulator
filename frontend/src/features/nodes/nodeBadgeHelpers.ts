import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';

/**
 * Decides which informational badges a Pod card renders.
 *
 * @param data - Pod node data (type, runtime/webserver values, display settings).
 * @returns Flags for the runtime, webserver, image, and assigned-node badges plus
 * `hasAnyBadge`; every flag is `false` for non-Pod nodes.
 * @remarks Image badges are always disabled here because the image tag is shown
 * as a key-value row in the Pod card. The node badge is hidden for stacked Pods
 * and when the user turned it off.
 */
export const getPodBadgeVisibility = (data: any) => {
  if (data?.type !== 'Pod') {
    return {
      showRuntime: false,
      showWebserver: false,
      showImage: false,
      showNodeBadge: false,
      hasAnyBadge: false,
    };
  }

  const { isStackedPod } = getPodReplicaInfo(data);
  const showRuntime = Boolean(data.displaySettings?.runtime !== false && data.runtime && data.runtime !== 'none');
  const showWebserver = Boolean(data.displaySettings?.webserver !== false && data.webserver && data.webserver !== 'none');
  // Container image tag is rendered as key-value row in Pod.tsx, so set showImage to false in NodePodBadges to prevent duplicate badge rendering
  const showImage = false;
  const showNodeBadge = Boolean(!isStackedPod && data.displaySettings?.assignedNode !== false);
  const hasAnyBadge = showRuntime || showWebserver || showImage || showNodeBadge;

  return { showRuntime, showWebserver, showImage, showNodeBadge, hasAnyBadge };
};
