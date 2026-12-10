/**
 * Recommendation-only VPA model.
 *
 * Mirrors the idea of the real VPA recommender without pretending to apply it:
 * it keeps a short in-memory history of observed usage per workload and derives
 * a target request (weighted percentile with exponential decay). Results are
 * surfaced in the UI; pod requests are never mutated by this module.
 */

/** One observed usage sample for a workload (simulation tick + milli/MiB units). */
export interface VpaSample {
  /** Simulation tick the sample was recorded at (used for decay). */
  t: number;
  /** Observed CPU usage in millicores. */
  cpuMilli: number;
  /** Observed memory usage in MiB. */
  memMiB: number;
}

export interface VpaRecommendation {
  cpuMilli: number;
  memMiB: number;
  samples: number;
}

/** Maximum samples retained per workload (bounded in-memory ring buffer). */
export const VPA_SAMPLE_WINDOW = 240;
/** Target quantile used for the recommended CPU request. */
export const VPA_CPU_QUANTILE = 0.9;
/** Target quantile used for the recommended memory request. */
export const VPA_MEMORY_QUANTILE = 0.9;
/** Half-life (in ticks) for the exponential decay applied to older samples. */
export const VPA_DECAY_HALF_LIFE_TICKS = 60;

const history = new Map<string, VpaSample[]>();

/** Records a usage sample for a workload, trimming to the bounded window. */
export const recordVpaSample = (workloadId: string, sample: VpaSample): void => {
  const series = history.get(workloadId) ?? [];
  series.push(sample);
  if (series.length > VPA_SAMPLE_WINDOW) {
    series.splice(0, series.length - VPA_SAMPLE_WINDOW);
  }
  history.set(workloadId, series);
};

/** Returns the retained samples for a workload (possibly empty). */
export const getVpaSamples = (workloadId: string): VpaSample[] => history.get(workloadId) ?? [];

/** Clears all in-memory history (used by tests or a hard reset). */
export const clearVpaHistory = (): void => {
  history.clear();
};

interface WeightedValue {
  value: number;
  weight: number;
}

const weightedQuantile = (values: WeightedValue[], quantile: number): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, entry) => sum + entry.weight, 0);
  if (totalWeight <= 0) return sorted[sorted.length - 1].value;

  let accumulated = 0;
  for (const entry of sorted) {
    accumulated += entry.weight;
    if (accumulated / totalWeight >= quantile) {
      return entry.value;
    }
  }
  return sorted[sorted.length - 1].value;
};

/**
 * Computes a recommendation from the given samples. Older samples are weighted
 * less via exponential decay (half-life `VPA_DECAY_HALF_LIFE_TICKS` ticks).
 */
export const recommendFromSamples = (samples: VpaSample[], nowTick: number): VpaRecommendation => {
  if (samples.length === 0) {
    return { cpuMilli: 0, memMiB: 0, samples: 0 };
  }

  const cpu: WeightedValue[] = [];
  const mem: WeightedValue[] = [];
  for (const sample of samples) {
    const age = Math.max(0, nowTick - sample.t);
    const weight = Math.pow(0.5, age / VPA_DECAY_HALF_LIFE_TICKS);
    cpu.push({ value: sample.cpuMilli, weight });
    mem.push({ value: sample.memMiB, weight });
  }

  return {
    cpuMilli: Math.max(1, Math.ceil(weightedQuantile(cpu, VPA_CPU_QUANTILE))),
    memMiB: Math.max(1, Math.ceil(weightedQuantile(mem, VPA_MEMORY_QUANTILE))),
    samples: samples.length,
  };
};

/** Formats a millicore value as a Kubernetes CPU quantity (e.g. `250m`). */
export const formatRecommendedCpu = (cpuMilli: number): string => `${cpuMilli}m`;
/** Formats a memory value as a Kubernetes memory quantity (e.g. `256Mi`). */
export const formatRecommendedMemory = (memMiB: number): string => `${memMiB}Mi`;

/** Serializes the whole in-memory history for persistence. */
export const serializeVpaHistory = (): Record<string, VpaSample[]> =>
  Object.fromEntries(history.entries());

/** Merges persisted history back into memory, keeping the bounded window. */
export const hydrateVpaHistory = (data: Record<string, VpaSample[]> | null | undefined): void => {
  if (!data) return;
  for (const [workloadId, samples] of Object.entries(data)) {
    if (!Array.isArray(samples) || samples.length === 0) continue;
    history.set(workloadId, samples.slice(-VPA_SAMPLE_WINDOW));
  }
};
