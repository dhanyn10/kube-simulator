import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { selectTrafficWeight } from '@/domain/k8s/trafficWeight';
import { safeRandom } from '@/lib/utils';

export interface WeightedInternetTraffic {
  readonly weight: number;
  readonly weightedTraffic: number;
}

/**
 * Combines Internet traffic volume with the active weight/mix profile.
 *
 * Each call selects one request type according to the profile probabilities and
 * multiplies the Internet node's raw traffic by the selected weight. Internet
 * nodes without a weight profile keep their original traffic unchanged.
 */
export const calculateInternetWeightedTraffic = (
  internet: Node,
  rawTraffic: number
): WeightedInternetTraffic => {
  if (rawTraffic <= 0) {
    return { weight: 1, weightedTraffic: 0 };
  }

  const profile = (internet.data as K8sNodeData | undefined)?.trafficWeightProfile;
  if (!profile) {
    return { weight: 1, weightedTraffic: rawTraffic };
  }

  const weight = selectTrafficWeight(profile, safeRandom());
  return {
    weight,
    weightedTraffic: Math.round(rawTraffic * weight),
  };
};
