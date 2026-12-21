/**
 * Backward-compatible entry point for the simulation context contract.
 *
 * The contract itself now lives in the domain layer (`@/domain/k8s/simulationContext`) so
 * that `lib/simulation*` modules never import the domain barrel. That barrel used to
 * re-export `domain/k8s/simulationEngine`, which imported `lib/simulation`, producing a
 * `lib -> domain -> lib` cycle.
 */
export * from '@/domain/k8s/simulationContext';
