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

  const applyData = useCallback((data: any) => {
    if (data.metrics) setMetrics(data.metrics);
    if (data.deployments) setDeployments(data.deployments);
    if (typeof data.canStart === 'boolean') {
      setCanStart(data.canStart);
    } else if (Array.isArray(data.deployments)) {
      setCanStart(data.deployments.length > 0);
    }
    if (typeof data.isSimulating === 'boolean') setIsSimulating(data.isSimulating);
    if (typeof data.isPaused === 'boolean') setIsPaused(data.isPaused);
    if (data.speed) setSimulationSpeed(data.speed);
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

    const gw = getBackendGateway();
    if (action === 'start' || action === 'resume') {
      await gw.startSimulation(options?.speed || simulationSpeed);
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

  useEffect(() => {
    const channel = new BroadcastChannel('monitoring-data');
    const gw = getBackendGateway();

    let hasReceivedViaBroadcast = false;

    channel.onmessage = (event) => {
      if (event.data.type === 'METRICS_UPDATE') {
        hasReceivedViaBroadcast = true;
        handleUpdate(event.data);
      } else if (event.data.type === 'THEME_SYNC') {
        setColorMode(event.data.colorMode);
      }
    };

    const unsubMetrics = gw.onEvent('metrics-update', (json: string) => {
      if (hasReceivedViaBroadcast) return;
      try {
        handleUpdate(JSON.parse(json));
      } catch {
        /* ignore parse error */
      }
    });

    const unsubSnap = gw.onEvent('simulation-snapshot-updated', (json: string) => {
      if (hasReceivedViaBroadcast) return;
      try {
        handleUpdate(JSON.parse(json));
      } catch {
        /* ignore parse error */
      }
    });

    const unsubTheme = gw.onEvent('theme-sync', (mode: any) => {
      setColorMode(mode);
    });

    // Request immediate state hydration
    channel.postMessage({ type: 'REQUEST_SNAPSHOT' });
    channel.postMessage({ type: 'DETACHED_OPEN' });
    gw.emitEvent('detached-open');
    (globalThis as any).runtime?.EventsEmit?.('detached-open');

    void gw.getSimulationSnapshot().then((raw) => {
      if (raw && raw !== '{}') {
        try { handleUpdate(JSON.parse(raw)); } catch { /* ignore */ }
      }
    });

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      channel.postMessage({ type: 'DETACHED_CLOSED' });
      gw.emitEvent('detached-closed');
      (globalThis as any).runtime?.EventsEmit?.('detached-closed');
      channel.close();
      unsubMetrics();
      unsubSnap();
      unsubTheme();
    };
  }, [handleUpdate]);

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
