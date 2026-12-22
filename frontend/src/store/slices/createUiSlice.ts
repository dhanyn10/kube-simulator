import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import type { UiSlice as UiSliceType } from '../ui/uiSliceTypes';
import { createUiIamSlice } from '@/features/iam/uiIamSlice';
import { createUiModalsSlice } from '../ui/uiModalsSlice';
import { createUiSettingsSlice } from '../ui/uiSettingsSlice';
import { createUiSimulationSlice } from '../ui/uiSimulationSlice';
import { createUiTerminalSlice } from '../ui/uiTerminalSlice';

export type { MiniMapPosition, UiSlice } from '../ui/uiSliceTypes';
export { getSimulationIntervalDuration } from '@/features/simulation/simulationTiming';

/**
 * Composes the UI state domains while preserving the original `UiSlice` shape.
 *
 * Simulation timing, tick processing and log building live under `ui/`; this
 * file only wires the sub-slices together so existing store consumers keep
 * importing from the same public module.
 */
export const createUiSlice: StateCreator<FlowState, [], [], UiSliceType> = (set, get, store) => ({
  ...createUiModalsSlice(set, get, store),
  ...createUiSettingsSlice(set, get, store),
  ...createUiIamSlice(set, get, store),
  ...createUiTerminalSlice(set, get, store),
  ...createUiSimulationSlice(set, get, store),
});
