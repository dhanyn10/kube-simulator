/**
 * Monitoring feature — public API.
 *
 * Covers the simulation control hooks, the system-monitor dashboards and the
 * shared chart/progress primitives they render.
 */


export { useSimulationSync } from './useSimulationSync';
export { DetachedMonitoring } from './DetachedMonitoring';
export { LogToast } from './LogToast';
export { CircularRingBuffer } from './RingBuffer';
export type { CanvasSeriesItem } from './CanvasRenderer';
export { hexToRgba, renderCanvasSeries, SystemMonitorCanvasRenderer } from './CanvasRenderer';
