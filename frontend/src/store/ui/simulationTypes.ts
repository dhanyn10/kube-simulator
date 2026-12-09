import type { FlowState } from '@/store/types';

/** Mutable handle to the single active simulation timer. */
export type SimulationIntervalRef = { current: ReturnType<typeof setInterval> | null };

/** Zustand-compatible setter used by simulation helpers. */
export type FlowStateSetter = (
  partial: Partial<FlowState> | ((state: FlowState) => Partial<FlowState>)
) => void;

/** Zustand-compatible getter used by simulation helpers. */
export type FlowStateGetter = () => FlowState;

/** Everything a single simulation tick needs from its runtime. */
export interface SimulationTickParams {
  state: FlowState;
  ticks: number;
  set: FlowStateSetter;
  get: FlowStateGetter;
  simulationInterval: SimulationIntervalRef;
}
