import { useCallback, useMemo } from 'react';
import { useFlowStore } from '@/store';
import { validateHpaTargets } from '@/features/simulation/simulationManager';
import { SIDEBAR_CHANNEL_NAME } from '@/hooks/useSidebarSync';

type SimulationAction = 'start' | 'pause' | 'resume' | 'stop' | 'speed';

const postDetachedSimulationControl = (action: SimulationAction, speed?: number) => {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(SIDEBAR_CHANNEL_NAME);
  channel.postMessage(
    speed === undefined
      ? { type: 'SIMULATION_CONTROL', action }
      : { type: 'SIMULATION_CONTROL', action, speed }
  );
  channel.close();
};

/**
 * Resolves simulation control state for the Traffic Profile window.
 * Attached mode drives the store directly; detached mode forwards commands to
 * the main window and mirrors the state locally for immediate feedback.
 */
export const useTrafficProfileSimulationControls = (detached: boolean) => {
  const colorMode = useFlowStore((state) => state.colorMode) as 'dark' | 'light';
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const isPaused = useFlowStore((state) => state.isPaused);
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);
  const startSimulation = useFlowStore((state) => state.startSimulation);
  const pauseSimulation = useFlowStore((state) => state.pauseSimulation);
  const stopSimulation = useFlowStore((state) => state.stopSimulation);
  const setSimulationSpeed = useFlowStore((state) => state.setSimulationSpeed);

  const hasInternet = useMemo(() => nodes.some((node) => node.type === 'Internet'), [nodes]);
  const hasHpaValidationError = useMemo(
    () => !validateHpaTargets(nodes, edges, savedResourceLimits),
    [nodes, edges, savedResourceLimits]
  );

  const handleStart = useCallback(() => {
    if (!detached) {
      startSimulation();
      return;
    }
    postDetachedSimulationControl('start');
    useFlowStore.setState({ isSimulating: true, isPaused: false });
  }, [detached, startSimulation]);

  const handlePause = useCallback(() => {
    if (!detached) {
      pauseSimulation();
      return;
    }
    postDetachedSimulationControl('pause');
    useFlowStore.setState({ isSimulating: false, isPaused: true });
  }, [detached, pauseSimulation]);

  const handleStop = useCallback(() => {
    if (!detached) {
      stopSimulation();
      return;
    }
    postDetachedSimulationControl('stop');
    useFlowStore.setState({ isSimulating: false, isPaused: false });
  }, [detached, stopSimulation]);

  const handleSpeedChange = useCallback((speed: number) => {
    const nextSpeed = speed as 1 | 5 | 10;
    if (!detached) {
      setSimulationSpeed(nextSpeed);
      return;
    }
    postDetachedSimulationControl('speed', nextSpeed);
    useFlowStore.setState({ simulationSpeed: nextSpeed });
  }, [detached, setSimulationSpeed]);

  return {
    colorMode,
    isSimulating,
    isPaused,
    hasInternet,
    canStart: hasInternet,
    hasHpaValidationError,
    startSimulation: handleStart,
    pauseSimulation: handlePause,
    stopSimulation: handleStop,
    setSimulationSpeed: handleSpeedChange,
  };
};
