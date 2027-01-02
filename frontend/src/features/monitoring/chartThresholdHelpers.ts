/**
 * Threshold reference line helpers for system-monitor CPU and memory charts.
 */

import type { SimulationMetricPoint } from '@/store/types';
import { HPA_DEFAULT_TARGET_CPU, normalizeHpaConfig } from '@/domain/k8s/hpaConfig';
import { resolveEffectiveHpaItem } from '@/domain/k8s/autoscalingOverrides';
import type { DeploymentSummary } from './types';

export interface ThresholdReferenceLine {
  value: number;
  label: string;
  badge: string;
  color: 'amber' | 'rose' | 'red';
  percentFromTop: number;
}

const CHART_HEIGHT_PX = 160;
const CHART_TOP_HEADROOM_PX = 10;

/**
 * Calculates percentage from top of chart canvas for threshold positioning,
 * aligned with the canvas mapping (`y = height - value * (height - 10) / max`).
 */
export const calculatePercentFromTop = (
  value: number,
  dynamicMax: number,
  chartHeight: number = CHART_HEIGHT_PX
): number => {
  if (dynamicMax <= 0 || chartHeight <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, value / dynamicMax));
  const y = chartHeight - ratio * (chartHeight - CHART_TOP_HEADROOM_PX);
  return Math.round((y / chartHeight) * 1000) / 10;
};

const getCpuThresholdLines = (
  dynamicMax: number,
  hasHpa: boolean = false,
  hpaTarget: number = HPA_DEFAULT_TARGET_CPU
): ThresholdReferenceLine[] => {
  const lines: ThresholdReferenceLine[] = [];
  if (hasHpa && hpaTarget <= dynamicMax) {
    lines.push({
      value: hpaTarget,
      label: `${hpaTarget}% HPA`,
      badge: `${hpaTarget}% HPA Target`,
      color: 'amber',
      percentFromTop: calculatePercentFromTop(hpaTarget, dynamicMax),
    });
  }
  if (90 <= dynamicMax) {
    lines.push({
      value: 90,
      label: '90% Throttle',
      badge: '90% Throttle Risk',
      color: 'rose',
      percentFromTop: calculatePercentFromTop(90, dynamicMax),
    });
  }
  if (dynamicMax > 100) {
    lines.push({
      value: 100,
      label: '100% Limit',
      badge: '100% Quota Limit',
      color: 'red',
      percentFromTop: calculatePercentFromTop(100, dynamicMax),
    });
  }
  return lines;
};

/**
 * Resolves the memory limit used to scale the system-monitor memory chart: returns the
 * highest `memoryLimit` seen on the latest metrics point of any deployment, or the
 * `fallbackLimit` when none found.
 *
 * @param deployments - Deployment summaries.
 * @param metrics - Simulation metrics keyed by deployment id.
 * @param fallbackLimit - Value used when no metrics have memoryLimit.
 * @returns Resolved memory limit (MiB).
 */
export const resolveMemoryLimit = (
  deployments: DeploymentSummary[] = [],
  metrics: Record<string, SimulationMetricPoint[]> = {},
  fallbackLimit: number = 256
): number => {
  let highestLimit = 0;
  for (const dep of deployments) {
    const lastPoint = metrics[dep.id]?.at(-1);
    if (lastPoint?.memoryLimit && lastPoint.memoryLimit > highestLimit) {
      highestLimit = lastPoint.memoryLimit;
    }
  }
  return highestLimit > 0 ? highestLimit : fallbackLimit;
};

const getMemoryThresholdLines = (
  dynamicMax: number,
  deployments: DeploymentSummary[] = [],
  metrics: Record<string, SimulationMetricPoint[]> = {},
  maxVal: number = 256
): ThresholdReferenceLine[] => {
  const memLimit = resolveMemoryLimit(deployments, metrics, maxVal);
  const softLimit = Math.round(memLimit * 0.85);
  const lines: ThresholdReferenceLine[] = [];

  if (softLimit <= dynamicMax && softLimit > 0) {
    lines.push({
      value: softLimit,
      label: '85% OOM Risk',
      badge: `85% OOM Risk (${softLimit} MiB)`,
      color: 'amber',
      percentFromTop: calculatePercentFromTop(softLimit, dynamicMax),
    });
  }
  if (memLimit <= dynamicMax && memLimit > 0) {
    lines.push({
      value: memLimit,
      label: `Limit: ${memLimit} MiB`,
      badge: `Limit: ${memLimit} MiB`,
      color: 'rose',
      percentFromTop: calculatePercentFromTop(memLimit, dynamicMax),
    });
  }
  return lines;
};

/**
 * Generates Kubernetes-native threshold reference lines (HPA, Throttle risk, Quota limit, OOM risk).
 */
export const getThresholdReferenceLines = (
  metricKey: string,
  dynamicMax: number,
  deployments: DeploymentSummary[] = [],
  metrics: Record<string, SimulationMetricPoint[]> = {},
  maxVal: number = 100,
  hasHpa: boolean = false,
  hpaTarget: number = HPA_DEFAULT_TARGET_CPU
): ThresholdReferenceLine[] => {
  if (metricKey === 'cpuPercent') {
    const isHpaPresent =
      hasHpa || deployments.some((d) => d.hasHpa || (Array.isArray(d.hpas) && d.hpas.length > 0));
    let resolvedHpaTarget = hpaTarget;
    if (resolvedHpaTarget === HPA_DEFAULT_TARGET_CPU) {
      for (const d of deployments) {
        const effectiveHpa = resolveEffectiveHpaItem(d.hpas);
        if (effectiveHpa) {
          resolvedHpaTarget = normalizeHpaConfig(effectiveHpa, 'attached').targetCPU;
          break;
        }
      }
    }
    return getCpuThresholdLines(dynamicMax, isHpaPresent, resolvedHpaTarget);
  }
  if (metricKey === 'memoryValue') {
    return getMemoryThresholdLines(dynamicMax, deployments, metrics, maxVal);
  }
  return [];
};
