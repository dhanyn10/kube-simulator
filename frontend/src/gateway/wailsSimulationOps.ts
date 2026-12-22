import type { WailsGatewayContext } from './wailsGatewayContext';
import { logger } from '@/features/logging/logger';

async function startSimulation(
  ctx: WailsGatewayContext,
  speed: number = 1
): Promise<boolean> {
  if (typeof ctx.app?.StartSimulation === 'function') {
    try {
      return await ctx.app.StartSimulation(speed);
    } catch (err) {
      logger.warn('[WailsBackendGateway] StartSimulation failed:', err);
    }
  }
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: true, isPaused: false, speed }));
  return true;
}

async function pauseSimulation(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.PauseSimulation === 'function') {
    try {
      return await ctx.app.PauseSimulation();
    } catch (err) {
      logger.warn('[WailsBackendGateway] PauseSimulation failed:', err);
    }
  }
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isPaused: true }));
  return true;
}

async function resumeSimulation(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.ResumeSimulation === 'function') {
    try {
      return await ctx.app.ResumeSimulation();
    } catch (err) {
      logger.warn('[WailsBackendGateway] ResumeSimulation failed:', err);
    }
  }
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isPaused: false }));
  return true;
}

async function stopSimulation(ctx: WailsGatewayContext): Promise<boolean> {
  if (typeof ctx.app?.StopSimulation === 'function') {
    try {
      return await ctx.app.StopSimulation();
    } catch (err) {
      logger.warn('[WailsBackendGateway] StopSimulation failed:', err);
    }
  }
  ctx.emitEvent('simulation-state-change', JSON.stringify({ isSimulating: false, isPaused: false }));
  return true;
}

async function setSimulationSpeed(ctx: WailsGatewayContext, speed: number): Promise<boolean> {
  if (typeof ctx.app?.SetSimulationSpeed === 'function') {
    try {
      return await ctx.app.SetSimulationSpeed(speed);
    } catch (err) {
      logger.warn('[WailsBackendGateway] SetSimulationSpeed failed:', err);
    }
  }
  ctx.emitEvent('simulation-speed-change', speed);
  return true;
}

async function broadcastSimulationSnapshot(
  ctx: WailsGatewayContext,
  snapshotJson: string
): Promise<boolean> {
  if (typeof ctx.app?.BroadcastSimulationSnapshot === 'function') {
    try {
      return await ctx.app.BroadcastSimulationSnapshot(snapshotJson);
    } catch (err) {
      logger.warn('[WailsBackendGateway] BroadcastSimulationSnapshot failed:', err);
    }
  }
  ctx.emitEvent('simulation-snapshot-updated', snapshotJson);
  return true;
}

async function getSimulationSnapshot(ctx: WailsGatewayContext): Promise<string> {
  if (typeof ctx.app?.GetSimulationSnapshot === 'function') {
    try {
      const snap = await ctx.app.GetSimulationSnapshot();
      if (snap) return snap;
    } catch (err) {
      logger.warn('[WailsBackendGateway] GetSimulationSnapshot failed:', err);
    }
  }
  return '{}';
}

export const wailsSimulationOps = {
  startSimulation,
  pauseSimulation,
  resumeSimulation,
  stopSimulation,
  setSimulationSpeed,
  broadcastSimulationSnapshot,
  getSimulationSnapshot,
};
