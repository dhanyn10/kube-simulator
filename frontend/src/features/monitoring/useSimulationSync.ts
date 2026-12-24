import { useEffect, useRef } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { broadcastMetrics } from '@/features/simulation/simulationManager';
import { resolvePrimaryHpaTarget } from '@/domain/k8s/hpaConfig';
import { handleSimulationControl } from './simulationControlHelpers';
import { resetSystemMonitorSession } from './systemMonitorSession';
import {
  applySimulationStateUpdate,
  parseSimulationStateEvent,
  syncBrokerSimulationState,
  type SimulationStateUpdate,
} from './simulationStateSync';

interface SimulationSyncOptions {
  onDetachOpen?: () => void;
}

/**
 * Hook to manage real-time synchronization between the main window simulation
 * and the detached standalone monitoring window (System Monitor view).
 *
 * Store state changes are fanned out over BroadcastChannel to the detached
 * dashboard and mirrored into the Go simulation broker. Broker state events are
 * applied back to the store so controls issued from either window always agree.
 */
export const useSimulationSync = (options?: SimulationSyncOptions) => {
  const setMonitoringDetached = useFlowStore((state) => state.setMonitoringDetached);
  const onDetachOpenRef = useRef(options?.onDetachOpen);

  useEffect(() => {
    onDetachOpenRef.current = options?.onDetachOpen;
  }, [options?.onDetachOpen]);

  useEffect(() => {
    const isDetachedMode =
      typeof globalThis !== 'undefined' &&
      new URLSearchParams(globalThis.location?.search || '').get('mode') === 'monitoring';
    if (isDetachedMode) return;

    const channel = new BroadcastChannel('monitoring-data');
    const gw = getBackendGateway();
    let applyingExternalState = false;

    const sendSnapshot = () => {
      const state = useFlowStore.getState();
      const workloadNodes = state.nodes.filter(
        (n) => n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet' || (n.type === 'Pod' && !n.parentId)
      );
      const hasInternet = state.nodes.some((n) => n.type === 'Internet');
      const canStart = hasInternet;
      const { hasHpa, targetCPU: hpaTarget } = resolvePrimaryHpaTarget(state.nodes, state.edges);

      broadcastMetrics(state.simulationMetrics, workloadNodes, {
        isSimulating: state.isSimulating,
        isPaused: state.isPaused,
        speed: state.simulationSpeed,
        canStart,
        hasInternet,
        hasHpa,
        hpaTarget,
        force: true,
      }, state.nodes);
    };

    const applyExternalState = (update: SimulationStateUpdate | null) => {
      if (!update) return;
      applyingExternalState = true;
      try {
        applySimulationStateUpdate(update, useFlowStore.getState);
      } finally {
        applyingExternalState = false;
      }
    };

    const handleOpen = () => {
      setMonitoringDetached(true);
      onDetachOpenRef.current?.();
      sendSnapshot();
    };

    const handleClose = () => {
      resetSystemMonitorSession();
      setMonitoringDetached(false);
    };

    channel.onmessage = (event) => {
      if (event.data?.type === 'DETACHED_OPEN') {
        handleOpen();
      } else if (event.data?.type === 'DETACHED_CLOSED') {
        handleClose();
      } else if (event.data?.type === 'REQUEST_SNAPSHOT') {
        sendSnapshot();
      } else if (event.data?.type === 'SIMULATION_CONTROL') {
        handleSimulationControl(event.data, useFlowStore.getState);
      } else if (event.data?.type === 'THEME_SYNC' && event.data.colorMode) {
        if (useFlowStore.getState().colorMode !== event.data.colorMode) {
          useFlowStore.setState({ colorMode: event.data.colorMode });
        }
      }
    };

    const unsubOpen = gw.onEvent('detached-open', handleOpen);
    const unsubClose = gw.onEvent('detached-closed', handleClose);
    const unsubSpeed = gw.onEvent('simulation-speed-change', (speed: unknown) => {
      applyExternalState(parseSimulationStateEvent(speed));
    });
    const unsubState = gw.onEvent('simulation-state-change', (raw: unknown) => {
      applyExternalState(parseSimulationStateEvent(raw));
    });
    const unsubSnapReq = gw.onEvent('request-monitoring-snapshot', sendSnapshot);

    const unsubStore = useFlowStore.subscribe((state, prevState) => {
      const stateChanged =
        state.isSimulating !== prevState.isSimulating ||
        state.isPaused !== prevState.isPaused ||
        state.simulationSpeed !== prevState.simulationSpeed;

      if (stateChanged) {
        channel.postMessage({
          type: 'SIMULATION_STATE',
          isSimulating: state.isSimulating,
          isPaused: state.isPaused,
          speed: state.simulationSpeed,
          canStart: state.nodes.some((node) => node.type === 'Internet'),
        });
        if (!applyingExternalState) {
          syncBrokerSimulationState(
            gw,
            {
              isSimulating: prevState.isSimulating,
              isPaused: prevState.isPaused,
              simulationSpeed: prevState.simulationSpeed,
            },
            {
              isSimulating: state.isSimulating,
              isPaused: state.isPaused,
              simulationSpeed: state.simulationSpeed,
            }
          );
        }
      }

      if (!state.isSimulating && state.nodes !== prevState.nodes) {
        sendSnapshot();
      }
    });

    return () => {
      unsubStore();
      channel.close();
      unsubOpen();
      unsubClose();
      unsubSpeed();
      unsubState();
      unsubSnapReq();
    };
  }, [setMonitoringDetached]);
};
