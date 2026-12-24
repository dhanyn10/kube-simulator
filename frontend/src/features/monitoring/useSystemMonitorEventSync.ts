import { useEffect } from 'react';
import { getBackendGateway } from '@/gateway';
import { parseSimulationStateEvent, type SimulationStateUpdate } from './simulationStateSync';
import type { SystemMonitorColorMode } from './systemMonitorTypes';

interface SystemMonitorEventSyncOptions {
  handleUpdate: (data: any) => void;
  setColorMode: (mode: SystemMonitorColorMode) => void;
  applyStateUpdate: (update: SimulationStateUpdate | null) => void;
  onEffectCleanup?: () => void;
}

/**
 * Subscribes the detached System Monitor to metrics, theme, and simulation
 * state from both BroadcastChannel and the Go backend event bus. Hydrates the
 * latest backend/state snapshot on mount and announces detach lifecycle.
 */
export const useSystemMonitorEventSync = ({
  handleUpdate,
  setColorMode,
  applyStateUpdate,
  onEffectCleanup,
}: SystemMonitorEventSyncOptions) => {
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
      } else if (event.data.type === 'SIMULATION_STATE') {
        applyStateUpdate(parseSimulationStateEvent(event.data));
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

    const unsubState = gw.onEvent('simulation-state-change', (raw: unknown) => {
      applyStateUpdate(parseSimulationStateEvent(raw));
    });

    const unsubSpeed = gw.onEvent('simulation-speed-change', (speed: unknown) => {
      applyStateUpdate(parseSimulationStateEvent(speed));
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
      onEffectCleanup?.();
      channel.postMessage({ type: 'DETACHED_CLOSED' });
      gw.emitEvent('detached-closed');
      (globalThis as any).runtime?.EventsEmit?.('detached-closed');
      channel.close();
      unsubMetrics();
      unsubSnap();
      unsubTheme();
      unsubState();
      unsubSpeed();
    };
  }, [applyStateUpdate, handleUpdate, onEffectCleanup, setColorMode]);
};
