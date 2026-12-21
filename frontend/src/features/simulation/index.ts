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

export * from './simulationTypes';
export * from './simulationReachability';
export * from './simulationPvc';
export * from './simulationTraffic';
export * from './simulationRecovery';
export * from './simulationRuntimeState';
export {
  parseConfigMapSettings,
  handleChaosModeSimulation,
  checkPortMismatch,
  logLogLevelStream,
  parseSecretSimulationSettings,
  checkSecretSimulationStatus,
  checkConfigMapSimulationStatus,
  processWorkloadSimulation,
} from './simulation';
export { runDomainSimulationStep } from './domainSimulationEngine';
