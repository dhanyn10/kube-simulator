/**
 * Custom hooks and state handlers for Monitoring Dashboard.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { useSimulationSync } from './useSimulationSync';
import { setMonitoringOpenWithReset } from './systemMonitorSession';

/**
 * State and handlers for the floating monitoring dashboard window.
 *
 * Tracks the draggable window position and derives cluster-wide CPU/memory
 * averages from the latest simulation metric point of each workload.
 *
 * @returns Monitoring open/detached flags, drag position and dashboard ref, the
 * workload list, simulation speed, cluster CPU/memory averages, an overload
 * flag, and the detach and mouse-down handlers.
 * @remarks Attaches global mouse listeners while dragging and closes the in-app
 * dashboard once the detached monitoring window takes over.
 */
export const useMonitoringDashboardHandler = () => {
  const isMonitoringOpen = useFlowStore((state) => state.isMonitoringOpen);
  const setMonitoringOpen = useFlowStore((state) => state.setMonitoringOpen);
  const isMonitoringDetached = useFlowStore((state) => state.isMonitoringDetached);
  const simulationMetrics = useFlowStore((state) => state.simulationMetrics);
  const nodes = useFlowStore((state) => state.nodes);
  const colorMode = useFlowStore((state) => state.colorMode);

  const [position, setPosition] = useState({ x: 400, y: 100 });
  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const dashboardRef = useRef<HTMLDivElement>(null);

  const workloads = nodes.filter(n =>
    n.type === 'Deployment' ||
    n.type === 'ReplicaSet' ||
    (n.type === 'Pod' && !n.parentId)
  );

  const handleDetachOpen = useCallback(() => {
    setMonitoringOpen(false);
  }, [setMonitoringOpen]);

  const handleClose = useCallback(() => {
    setMonitoringOpenWithReset(false);
  }, []);

  useSimulationSync({ onDetachOpen: handleDetachOpen });

  const handleDetach = async () => {
    await getBackendGateway().openSimulationWindow();
    setMonitoringOpen(false);
  };

  useEffect(() => {
    isDraggingRef.current = isDragging;
  }, [isDragging]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const rect = dashboardRef.current?.getBoundingClientRect();
      const panelWidth = rect?.width ?? 420;
      const maxX = Math.max(0, (globalThis.innerWidth ?? panelWidth) - panelWidth);
      const maxY = Math.max(0, (globalThis.innerHeight ?? 0) - 48);
      setPosition({
        x: Math.min(Math.max(0, event.clientX - dragStart.current.x), maxX),
        y: Math.min(Math.max(0, event.clientY - dragStart.current.y), maxY)
      });
    };
    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const handleMouseDown = (event: React.MouseEvent) => {
    event.preventDefault?.();
    isDraggingRef.current = true;
    setIsDragging(true);
    dragStart.current = {
      x: event.clientX - position.x,
      y: event.clientY - position.y
    };
  };

  const isSimulating = useFlowStore((state) => state.isSimulating);
  const simulationSpeed = useFlowStore((state) => state.simulationSpeed) || 1;

  let totalCpu = 0;
  let totalMem = 0;
  let activeCount = 0;
  workloads.forEach((w) => {
    const pts = simulationMetrics[w.id];
    if (pts && pts.length > 0) {
      const last = pts.at(-1);
      if (last) {
        totalCpu += last.cpuPercent || 0;
        totalMem += last.memoryPercent || 0;
        activeCount++;
      }
    }
  });
  const clusterCpuAvg = activeCount > 0 ? Math.round(totalCpu / activeCount) : 0;
  const clusterMemAvg = activeCount > 0 ? Math.round(totalMem / activeCount) : 0;
  const isOverloaded = workloads.some(w => {
    const last = simulationMetrics[w.id]?.at(-1);
    return Boolean(last?.isOOM || last?.isThrottled);
  });

  return {
    isMonitoringOpen,
    setMonitoringOpen,
    isMonitoringDetached,
    simulationMetrics,
    colorMode,
    position,
    dashboardRef,
    workloads,
    isSimulating,
    simulationSpeed,
    clusterCpuAvg,
    clusterMemAvg,
    isOverloaded,
    handleClose,
    handleDetach,
    handleMouseDown,
  };
};
