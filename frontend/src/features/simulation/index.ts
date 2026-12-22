/**
 * Simulation feature — public API.
 *
 * Owns the cluster simulation engine: per-tick workload processing, PVC
 * readiness, network reachability, resource metrics, OOM recovery and the
 * domain-driven step runner. Consumers import from `@/features/simulation`.
 *
 * The `SimulationContext` contract itself stays in the domain layer
 * (`@/domain/k8s/simulationContext`) so the engine has a stable port.
 */


export type { SimulationContext } from './simulationTypes';
export { updateNodeData, emitSimulationLog } from './simulationTypes';
export { isServiceSelectorMatching, hasValidServiceSelectorTarget, hasValidIngressBackend, calculateReachability, isWorkloadNodeUnready, isInternetConnectionUnhealthy, isInternetConnectionRed } from './simulationReachability';
export { countConnectedPvcReplicas, handlePvcMultiAttachError, resolvePvcMultiAttachError, checkPvcReadiness, handleUnboundPvcs, handleBoundPvcs } from './simulationPvc';
export { isSimulationWorkload, getReachableWorkloadCount, calculateIncomingTraffic, getInterpolatedProfileTraffic, updateInternetTraffic, calculateResponseLatencyMs, calculateResourceMetrics, HPA_SCALE_DOWN_STABILIZATION_TICKS, calculateDesiredReplicas, handleHpaScaling } from './simulationTraffic';
export { scheduleRecovery, handleOomCrashes } from './simulationRecovery';
export { SIMULATION_RUNTIME_FIELDS, SIMULATION_RUNTIME_DEFAULTS, hasSimulationRuntimeState, clearSimulationRuntimeState, stripSimulationRuntimeState, sanitizeNodesRuntimeState } from './simulationRuntimeState';
export { parseConfigMapSettings, handleChaosModeSimulation, checkPortMismatch, logLogLevelStream, parseSecretSimulationSettings, checkSecretSimulationStatus, checkConfigMapSimulationStatus, processWorkloadSimulation } from './simulation';
export { runDomainSimulationStep } from './domainSimulationEngine';
