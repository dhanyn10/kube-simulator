import { describe, it, expect } from 'vitest';
import {
  SIMULATION_RUNTIME_FIELDS,
  SIMULATION_RUNTIME_DEFAULTS,
  clearSimulationRuntimeState,
  hasSimulationRuntimeState,
} from '@/lib/simulationRuntimeState';

describe('simulationRuntimeState', () => {
  it('exposes a default for every runtime field', () => {
    for (const field of SIMULATION_RUNTIME_FIELDS) {
      expect(SIMULATION_RUNTIME_DEFAULTS[field]).toBe(0);
    }
  });

  it('detects runtime state only when a runtime field is present', () => {
    expect(hasSimulationRuntimeState(undefined)).toBe(false);
    expect(hasSimulationRuntimeState({ label: 'web' })).toBe(false);
    expect(hasSimulationRuntimeState({ currentCPU: 0 })).toBe(true);
    expect(hasSimulationRuntimeState({ lowCpuTicks: 0 })).toBe(true);
  });

  it('resets present runtime fields and preserves configuration fields', () => {
    const data = { label: 'web', targetCPU: 60, currentCPU: 91, lowCpuTicks: 5 };

    const cleared = clearSimulationRuntimeState(data);

    expect(cleared).toEqual({ label: 'web', targetCPU: 60, currentCPU: 0, lowCpuTicks: 0 });
    expect(data.currentCPU).toBe(91);
  });

  it('does not add runtime fields that were never present', () => {
    const cleared = clearSimulationRuntimeState({ label: 'web', targetCPU: 60 });

    expect(cleared).toEqual({ label: 'web', targetCPU: 60 });
    expect('currentCPU' in cleared).toBe(false);
    expect('lowCpuTicks' in cleared).toBe(false);
  });
});
