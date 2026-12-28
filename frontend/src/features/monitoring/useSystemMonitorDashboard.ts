import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getBackendGateway } from '@/gateway';
import { isWailsDesktop } from '@/gateway/mocks';
import { useFlowStore } from '@/store';
import { SimulationMetricPoint } from '@/store/types';
import { HPA_DEFAULT_TARGET_CPU, resolvePrimaryHpaTarget } from '@/domain/k8s/hpaConfig';
import {
  TimeRangeFilter,
  DeploymentSummary,
  SimulationSpeed,
  SystemMonitorColorMode,
} from './systemMonitorTypes';
import { parseHpaToken } from './systemMonitorHpaToken';
import { computeClusterTotals, formatSimulatedTime } from './systemMonitorDashboardMetrics';
import { createIncrementalChartAggregator } from './incrementalChartAggregator';
import { usePersistedMetricHistory } from './usePersistedMetricHistory';
import { resetSystemMonitorSession } from './systemMonitorSession';
import { useSystemMonitorEventSync } from './useSystemMonitorEventSync';
import type { SimulationStateUpdate } from './simulationStateSync';

const resolveCanStart = (data: any): boolean | undefined => {
  if (Array.isArray(data.deployments)) {
    // Live metric ticks always derive canStart from the Internet node and may
    // omit it; an explicit true or any workload keeps playback available.
    return data.canStart === true || data.deployments.length > 0;
  }
  return typeof data.canStart === 'boolean' ? data.canStart : undefined;
};

export * from './systemMonitorHpaToken';

/**
 * Data source and controls for the detached system-monitor dashboard.
 *
 * Subscribes to simulation metrics over `BroadcastChannel` and backend events,
 * throttles payloads through `requestAnimationFrame`, and derives cluster totals,
 * effective HPA state, and the simulated clock.
 *
 * @returns Metrics per workload, deployment summaries, simulation/pause state
 * and speed, theme state with `toggleTheme`, the selected time range, aggregated
 * cluster totals, effective HPA state/target, and the close/maximize handlers.
 * @remarks Requests an immediate snapshot on mount, ignores payloads older than
 * the last processed timestamp, and cleans up subscriptions on unmount.
 */
export const useSystemMonitorDashboard = () => {
  const [metrics, setMetrics] = useState<Record<string, SimulationMetricPoint[]>>({});
  const [deployments, setDeployments] = useState<DeploymentSummary[]>([]);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [simulationSpeed, setSimulationSpeed] = useState<SimulationSpeed>(1);
  const storeColorMode = useFlowStore((state) => state.colorMode);
  const [colorMode, setColorMode] = useState<SystemMonitorColorMode>(() => (useFlowStore.getState().colorMode as SystemMonitorColorMode) || 'dark');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('1h');
  const [canStart, setCanStart] = useState<boolean>(false);
  const [hasHpa, setHasHpa] = useState<boolean>(false);
  const [hpaTarget, setHpaTarget] = useState<number>(HPA_DEFAULT_TARGET_CPU);
  const { savedHistory, isSavedHistoryLoading, reloadSavedHistory } =
    usePersistedMetricHistory();

  useEffect(() => {
    if (storeColorMode) {
      setColorMode(storeColorMode as SystemMonitorColorMode);
    }
  }, [storeColorMode]);

  // Select a primitive string token ("hasHpa:targetCPU") from store so Zustand's === equality prevents
  // re-rendering the entire dashboard during high-speed simulation ticks when node positions or ticks change.
  const storeHpaToken = useFlowStore((state) => {
    const { hasHpa, targetCPU } = resolvePrimaryHpaTarget(state.nodes, state.edges);
    return `${hasHpa}:${targetCPU}`;
  });

  const { hasHpa: storeHasHpa, target: storeHpaTarget } = parseHpaToken(storeHpaToken);

  const hasLiveMetrics = useMemo(
    () => Object.values(metrics).some((points) => points.length > 0),
    [metrics]
  );
  const activeSavedHistory =
    savedHistory && deployments.length === 0 && !hasLiveMetrics ? savedHistory : null;
  const displayedMetrics = activeSavedHistory ? activeSavedHistory.metrics : metrics;
  const displayedDeployments = activeSavedHistory ? activeSavedHistory.deployments : deployments;
  const displayedSimulatedTime = useMemo(
    () => formatSimulatedTime(displayedMetrics),
    [displayedMetrics]
  );

  const lastProcessedTimestampRef = useRef<number>(0);
  const pendingDataRef = useRef<any>(null);
  const rafIdRef = useRef<number | null>(null);
  // Once an explicit playback state arrives (SIMULATION_STATE, broker state, or
  // a local control), metrics payloads must not overwrite it because a queued
  // pre-pause snapshot can be applied after the pause state.
  const hasExplicitPlaybackStateRef = useRef<boolean>(false);

  const applyData = useCallback((data: any) => {
    if (data.metrics) setMetrics(data.metrics);
    if (data.deployments) setDeployments(data.deployments);
    const nextCanStart = resolveCanStart(data);
    if (nextCanStart !== undefined) setCanStart(nextCanStart);
    if (!hasExplicitPlaybackStateRef.current) {
      if (typeof data.isSimulating === 'boolean') setIsSimulating(data.isSimulating);
      if (typeof data.isPaused === 'boolean') setIsPaused(data.isPaused);
      if (data.speed) setSimulationSpeed(data.speed);
    }
    if (typeof data.hasHpa === 'boolean') {
      setHasHpa(data.hasHpa);
    } else if (Array.isArray(data.deployments)) {
      const depHasHpa = data.deployments.some((d: any) => d.hasHpa || (Array.isArray(d.hpas) && d.hpas.length > 0));
      setHasHpa(depHasHpa);
    }
    if (typeof data.hpaTarget === 'number' && !Number.isNaN(data.hpaTarget)) {
      setHpaTarget(data.hpaTarget);
    }
  }, []);

  const handleUpdate = useCallback((data: any) => {
    if (!data) return;
    if (typeof data.timestamp === 'number') {
      if (data.timestamp <= lastProcessedTimestampRef.current) {
        return;
      }
      lastProcessedTimestampRef.current = data.timestamp;
    }

    if (process.env.NODE_ENV === 'test') {
      applyData(data);
      return;
    }

    pendingDataRef.current = data;
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (pendingDataRef.current) {
          applyData(pendingDataRef.current);
          pendingDataRef.current = null;
        }
      });
    }
  }, [applyData]);

  const sendControl = useCallback(async (action: string, options?: { speed?: number; multiplier?: number }) => {
    const channel = new BroadcastChannel('monitoring-data');
    channel.postMessage({ type: 'SIMULATION_CONTROL', action, ...options });
    channel.close();
    hasExplicitPlaybackStateRef.current = true;

    const gw = getBackendGateway();
    if (action === 'start' || action === 'resume') {
      const nextSpeed = (options?.speed || simulationSpeed) as SimulationSpeed;
      await gw.startSimulation(nextSpeed);
      setSimulationSpeed(nextSpeed);
      setIsSimulating(true);
      setIsPaused(false);
    } else if (action === 'pause') {
      await gw.pauseSimulation();
      // Match the main window: a paused simulation is no longer "simulating",
      // but is still active so Resume and Stop remain available.
      setIsSimulating(false);
      setIsPaused(true);
    } else if (action === 'stop') {
      await gw.stopSimulation();
      setIsSimulating(false);
      setIsPaused(false);
    } else if (action === 'speed' && options?.speed) {
      await gw.setSimulationSpeed(options.speed);
      setSimulationSpeed(options.speed as SimulationSpeed);
    }
  }, [simulationSpeed]);

  const applyStateUpdate = useCallback((update: SimulationStateUpdate | null) => {
    if (!update) return;
    if (update.speed !== undefined || update.isSimulating !== undefined || update.isPaused !== undefined) {
      hasExplicitPlaybackStateRef.current = true;
    }
    if (update.speed !== undefined) setSimulationSpeed(update.speed);
    if (update.isSimulating !== undefined) setIsSimulating(update.isSimulating);
    if (update.isPaused !== undefined) setIsPaused(update.isPaused);
    if (update.canStart !== undefined) setCanStart(update.canStart);
  }, []);

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current === null) return;
    cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = null;
  }, []);

  useSystemMonitorEventSync({
    handleUpdate,
    setColorMode,
    applyStateUpdate,
    onEffectCleanup: cancelPendingFrame,
  });

  // Aggregate cluster metrics computation
  const clusterTotals = useMemo(
    () => computeClusterTotals(displayedDeployments, displayedMetrics),
    [displayedDeployments, displayedMetrics]
  );

  const chartAggregatorRef = useRef<ReturnType<typeof createIncrementalChartAggregator> | null>(null);
  if (!chartAggregatorRef.current) {
    chartAggregatorRef.current = createIncrementalChartAggregator();
  }

  const chartData = useMemo(
    () => chartAggregatorRef.current!.getChartData(displayedMetrics, displayedDeployments, timeRange),
    [displayedMetrics, displayedDeployments, timeRange]
  );

  const effectiveHasHpa = hasHpa || storeHasHpa;
  const effectiveHpaTarget = storeHasHpa ? storeHpaTarget : hpaTarget;

  const toggleTheme = useCallback(() => {
    const newMode: SystemMonitorColorMode = colorMode === 'dark' ? 'light' : 'dark';
    setColorMode(newMode);
    useFlowStore.getState().setColorMode(newMode);
    const channel = new BroadcastChannel('monitoring-data');
    channel.postMessage({ type: 'THEME_SYNC', colorMode: newMode });
    channel.close();
    getBackendGateway().emitEvent('theme-sync', newMode);
    const runtime = (globalThis as any).runtime;
    runtime?.EventsEmit?.('theme-sync', newMode);
  }, [colorMode]);

  const handleCloseWindow = useCallback(() => {
    void getBackendGateway().closeSimulationWindow();
    resetSystemMonitorSession();
    useFlowStore.getState().setMonitoringOpen(false);
    useFlowStore.getState().setMonitoringDetached(false);
    if (!isWailsDesktop() && process.env.NODE_ENV !== 'test') {
      try {
        globalThis.close?.();
      } catch {
        // Fallback for browser popup
      }
    }
  }, []);

  const handleMaximizeWindow = useCallback(() => {
    void getBackendGateway().maximizeWindow();
  }, []);

  return {
    metrics: displayedMetrics,
    deployments: displayedDeployments,
    isSimulating,
    isPaused,
    simulationSpeed,
    colorMode,
    toggleTheme,
    timeRange,
    setTimeRange,
    simulatedTime: displayedSimulatedTime,
    sendControl,
    clusterTotals,
    chartData,
    canStart,
    hasHpa: effectiveHasHpa,
    hpaTarget: effectiveHpaTarget,
    isUsingSavedHistory: activeSavedHistory !== null,
    savedHistoryRunId: activeSavedHistory?.runId ?? '',
    savedHistoryPointCount: activeSavedHistory?.pointCount ?? 0,
    isSavedHistoryLoading,
    reloadSavedHistory,
    handleCloseWindow,
    handleMaximizeWindow,
  };
};
