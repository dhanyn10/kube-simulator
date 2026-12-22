/**
 * Parses a Kubernetes CPU limit or request specification into millicores (`m`).
 * Handles millicore strings (`'500m'`), core strings (`'1.5'`, `'2'`), and numeric inputs.
 *
 * @param cpu - Raw CPU value string or number.
 * @returns CPU value normalized to millicores (e.g. `'1.5'` -> `1500`, `'250m'` -> `250`). Default: `500`.
 */
export function parseCPU(cpu: string | number | undefined): number {
  if (cpu === undefined || cpu === null || cpu === '') return 500;
  if (typeof cpu === 'number') return cpu;
  if (cpu.endsWith('m')) return Number.parseInt(cpu, 10) || 500;
  const val = Number.parseFloat(cpu);
  return Number.isNaN(val) ? 500 : val * 1000;
}

/**
 * Parses a Kubernetes memory limit or request specification into Mebibytes (`Mi`).
 * Handles Mebibytes strings (`'512Mi'`), Gibibytes strings (`'1.5Gi'`), and numeric inputs.
 *
 * @param mem - Raw memory value string or number.
 * @returns Memory value normalized to Mebibytes (e.g. `'1.5Gi'` -> `1536`, `'256Mi'` -> `256`). Default: `512`.
 */
export function parseMemory(mem: string | number | undefined): number {
  if (mem === undefined || mem === null || mem === '') return 512;
  if (typeof mem === 'number') return mem;
  if (mem.endsWith('Mi')) return Number.parseInt(mem, 10) || 512;
  if (mem.endsWith('Gi')) {
    const val = Number.parseFloat(mem);
    return Number.isNaN(val) ? 512 : val * 1024;
  }
  const val = Number.parseFloat(mem);
  return Number.isNaN(val) ? 512 : val;
}

/**
 * Formats CPU millicores (`m`) into a human-readable display string.
 *
 * @param milli - CPU value in millicores (e.g. `2500`, `500`).
 * @returns Formatted CPU string (e.g. `2500` -> `'2.5 Core'`, `500` -> `'500m'`).
 */
export function formatCPU(milli: number): string {
  if (milli >= 1000) return `${(milli / 1000).toFixed(1)} Core`;
  return `${Math.round(milli)}m`;
}

/**
 * Formats memory in Mebibytes (`Mi`) into a human-readable display string.
 *
 * @param mib - Memory value in Mebibytes (e.g. `2048`, `512`).
 * @returns Formatted memory string (e.g. `2048` -> `'2.0 Gi'`, `512` -> `'512 Mi'`).
 */
export function formatMemory(mib: number): string {
  if (mib >= 1024) return `${(mib / 1024).toFixed(1)} Gi`;
  return `${Math.round(mib)} Mi`;
}

/**
 * Validates that resource limits are greater than or equal to resource requests for Kubernetes workloads.
 *
 * @param data - Object containing `cpuRequest`, `cpuLimit`, `memoryRequest`, and `memoryLimit`.
 * @returns Object with boolean error flags: `{ isCpuError, isMemError, hasError }`.
 */
export type PodQoSClass = 'Guaranteed' | 'Burstable' | 'BestEffort';

/**
 * Determines the Kubernetes Quality of Service (QoS) Class for a workload.
 *
 * - Guaranteed: Both CPU and Memory limits are defined, and requests either match limits or are omitted (defaulting to limits).
 * - Burstable: At least one request or limit is defined, but does not meet Guaranteed criteria.
 * - BestEffort: No requests and no limits are defined.
 *
 * @param data - Object containing optional CPU and Memory request and limit strings.
 * @returns QoS Class name string: 'Guaranteed' | 'Burstable' | 'BestEffort'.
 */
export function getPodQoSClass(data: {
  cpuRequest?: string;
  cpuLimit?: string;
  memoryRequest?: string;
  memoryLimit?: string;
}): PodQoSClass {
  const hasCpuReq = Boolean(data.cpuRequest);
  const hasCpuLim = Boolean(data.cpuLimit);
  const hasMemReq = Boolean(data.memoryRequest);
  const hasMemLim = Boolean(data.memoryLimit);

  if (!hasCpuReq && !hasCpuLim && !hasMemReq && !hasMemLim) {
    return 'BestEffort';
  }

  if (hasCpuLim && hasMemLim) {
    const cpuMatches = !hasCpuReq || parseCPU(data.cpuRequest) === parseCPU(data.cpuLimit);
    const memMatches = !hasMemReq || parseMemory(data.memoryRequest) === parseMemory(data.memoryLimit);
    if (cpuMatches && memMatches) {
      return 'Guaranteed';
    }
  }

  return 'Burstable';
}

/**
 * Validates CPU and memory resource requests against limits for a Kubernetes workload node.
 *
 * @param data - Node data containing `cpuRequest`, `cpuLimit`, `memoryRequest`, and `memoryLimit`.
 * @returns Validation result with `valid` boolean and optional `error` message.
 */
export function validateResourceLimits(data: any) {
  const cpuReq = parseCPU(data.cpuRequest);
  const cpuLim = parseCPU(data.cpuLimit);
  const memReq = parseMemory(data.memoryRequest);
  const memLim = parseMemory(data.memoryLimit);

  const isCpuError = !!data.cpuLimit && cpuLim < cpuReq;
  const isMemError = !!data.memoryLimit && memLim < memReq;

  return {
    isCpuError,
    isMemError,
    hasError: isCpuError || isMemError
  };
}
