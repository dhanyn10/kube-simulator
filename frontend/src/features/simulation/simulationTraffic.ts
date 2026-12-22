export {
  isSimulationWorkload,
  getReachableWorkloadCount,
  calculateIncomingTraffic,
  getInterpolatedProfileTraffic,
  updateInternetTraffic,
} from './simulationTrafficIncoming';
export {
  calculateResponseLatencyMs,
  calculateResourceMetrics,
} from './simulationTrafficMetrics';
export {
  HPA_SCALE_DOWN_STABILIZATION_TICKS,
  calculateDesiredReplicas,
  handleHpaScaling,
} from './simulationTrafficHpa';
