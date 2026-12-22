import { describe, it, expect } from 'vitest';
import {
  SIMULATION_RUNTIME_FIELDS,
  SIMULATION_RUNTIME_DEFAULTS,
  clearSimulationRuntimeState,
  stripSimulationRuntimeState,
  sanitizeNodesRuntimeState,
  hasSimulationRuntimeState,
} from '@/domain/k8s/simulationRuntimeState';

describe('simulationRuntimeState', () => {
  it('exposes a defined default for every runtime field', () => {
    for (const field of SIMULATION_RUNTIME_FIELDS) {
      expect(SIMULATION_RUNTIME_DEFAULTS[field]).not.toBeUndefined();
    }
    // Numeric gauges reset to zero.
    expect(SIMULATION_RUNTIME_DEFAULTS.currentCPU).toBe(0);
    expect(SIMULATION_RUNTIME_DEFAULTS.lowCpuTicks).toBe(0);
    expect(SIMULATION_RUNTIME_DEFAULTS.vpaSampleCount).toBe(0);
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

  it('strips runtime fields from node data and node arrays', () => {
    const stripped = stripSimulationRuntimeState({
      label: 'hpa',
      targetCPU: 70,
      currentCPU: 85,
      lowCpuTicks: 3,
    });
    expect(stripped).toEqual({ label: 'hpa', targetCPU: 70 });

    const sanitized = sanitizeNodesRuntimeState([
      { id: 'n1', data: { label: 'hpa', currentCPU: 85, lowCpuTicks: 2 } },
      { id: 'n2' },
    ]);
    expect(sanitized).toEqual([
      { id: 'n1', data: { label: 'hpa' } },
      { id: 'n2' },
    ]);
  });
});
