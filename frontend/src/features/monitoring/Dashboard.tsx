import { useEffect, useState, useMemo, type MouseEvent } from 'react';
import { classNames } from '@/lib/utils';
import { useSystemMonitorDashboard } from './useSystemMonitorDashboard';
import { SystemMonitorHeader } from './Header';
import { SystemMonitorTimeSeriesPanel } from './TimeSeriesPanel';
import { SystemMonitorReplicasPanel } from './ReplicasPanel';
import { SystemMonitorNetworkPanel } from './NetworkPanel';
import { SystemMonitorContextMenu } from './ContextMenu';
import { SystemMonitorEmptyState } from './SystemMonitorEmptyState';
import { SystemMonitorFooter } from './SystemMonitorFooter';
import { SystemMonitorOverloadBanner } from './SystemMonitorOverloadBanner';
import { SystemMonitorHistoryBanner } from './SystemMonitorHistoryBanner';
import { SystemMonitorKpiGrid } from './SystemMonitorKpiGrid';
import {
  extractSparkline,
  getPodThreshold,
  getUtilizationThreshold,
} from './dashboardHelpers';

export const SystemMonitorDashboard = () => {
  const {
    metrics,
    deployments,
    isSimulating,
    isPaused,
    simulationSpeed,
    colorMode,
    toggleTheme,
    timeRange,
    setTimeRange,
    simulatedTime,
    sendControl,
    clusterTotals,
    chartData,
    canStart,
    hasHpa,
    hpaTarget,
    isUsingSavedHistory = false,
    savedHistoryRunId = '',
    savedHistoryPointCount = 0,
    isSavedHistoryLoading = false,
    reloadSavedHistory,
    handleCloseWindow,
    handleMaximizeWindow,
  } = useSystemMonitorDashboard();

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  const handleContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY });
  };

  useEffect(() => {
    const isDarkMode = colorMode === 'dark';
    document.documentElement.classList.toggle('dark', isDarkMode);
    document.documentElement.classList.toggle('light', !isDarkMode);
    document.body.classList.toggle('dark', isDarkMode);
    document.body.classList.toggle('light', !isDarkMode);
  }, [colorMode]);

  const isDark = colorMode === 'dark';
  const cpuSparkline = useMemo(() => extractSparkline(deployments, metrics, 'cpuPercent'), [deployments, metrics]);
  const memSparkline = useMemo(() => extractSparkline(deployments, metrics, 'memoryPercent'), [deployments, metrics]);

  const cpuThreshold = getUtilizationThreshold(clusterTotals.cpuPercent);
  const memThreshold = getUtilizationThreshold(clusterTotals.memoryPercent);
  const podThreshold = getPodThreshold(clusterTotals.readyPods, clusterTotals.totalPods);
  const errorThreshold = clusterTotals.errorRate > 0 ? 'critical' : 'normal';
  const isOverloaded = deployments.some(dep => {
    const last = metrics[dep.id]?.at(-1);
    return Boolean(last?.isThrottled || last?.isOOM);
  });

  return (
    <div
      onContextMenu={handleContextMenu}
      className={classNames(
        'h-screen w-screen flex flex-col font-sans transition-colors overflow-hidden select-none',
        isOverloaded && 'ring-1 ring-inset ring-red-500',
        isDark ? 'bg-[#111217] text-slate-200' : 'bg-slate-50 text-slate-800'
      )}
    >
      {/* System Monitor Navigation & Control Toolbar */}
      <SystemMonitorHeader
        isSimulating={isSimulating}
        isPaused={isPaused}
        simulationSpeed={simulationSpeed}
        timeRange={timeRange}
        setTimeRange={setTimeRange}
        sendControl={sendControl}
        colorMode={colorMode}
        simulatedTime={simulatedTime}
        canStart={canStart}
        onClose={handleCloseWindow}
        onMaximize={handleMaximizeWindow}
      />

      {isUsingSavedHistory && (
        <SystemMonitorHistoryBanner
          isDark={isDark}
          runId={savedHistoryRunId}
          pointCount={savedHistoryPointCount}
          isLoading={isSavedHistoryLoading}
          onReload={() => void reloadSavedHistory?.()}
        />
      )}

      {isOverloaded && <SystemMonitorOverloadBanner isDark={isDark} />}

      {/* Main Dashboard Body: scrollbar lives inside the window with a right gutter so the
          frameless window's right edge stays free for native resize */}
      <div className="flex-1 min-h-0 flex pr-1.5">
        <div
          data-testid="system-monitor-scroll-area"
          className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden custom-scrollbar"
        >
          <main className="p-3 sm:p-5 space-y-3 sm:space-y-5 max-w-[1600px] w-full mx-auto">
            {/* KPI SingleStat Row */}
            <SystemMonitorKpiGrid
              clusterTotals={clusterTotals}
              colorMode={colorMode}
              cpuSparkline={cpuSparkline}
              memSparkline={memSparkline}
              cpuThreshold={cpuThreshold}
              memThreshold={memThreshold}
              podThreshold={podThreshold}
              errorThreshold={errorThreshold}
            />

            {/* Time-Series Charts Grid */}
            {deployments.length === 0 ? (
              <SystemMonitorEmptyState isDark={isDark} />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-5">
                <SystemMonitorTimeSeriesPanel
                  title="CPU Utilization (%)"
                  description="Processor load per deployment"
                  deployments={deployments}
                  metrics={metrics}
                  metricKey="cpuPercent"
                  unit="%"
                  maxVal={100}
                  showThresholds={true}
                  colorMode={colorMode}
                  interval={timeRange}
                  isSimulating={isSimulating && !isPaused}
                  hasHpa={hasHpa}
                  hpaTarget={hpaTarget}
                  chartData={chartData?.cpu}
                />

                <SystemMonitorTimeSeriesPanel
                  title="Memory Allocation (MiB)"
                  description="Working set per deployment"
                  deployments={deployments}
                  metrics={metrics}
                  metricKey="memoryValue"
                  unit=" MiB"
                  maxVal={256}
                  showThresholds={true}
                  colorMode={colorMode}
                  interval={timeRange}
                  isSimulating={isSimulating && !isPaused}
                  chartData={chartData?.memory}
                />

                <SystemMonitorNetworkPanel
                  deployments={deployments}
                  metrics={metrics}
                  colorMode={colorMode}
                  interval={timeRange}
                  isSimulating={isSimulating && !isPaused}
                  chartData={chartData?.network}
                />

                <SystemMonitorReplicasPanel
                  deployments={deployments}
                  metrics={metrics}
                  colorMode={colorMode}
                  interval={timeRange}
                  isSimulating={isSimulating && !isPaused}
                  chartData={chartData?.replicas}
                />
              </div>
            )}
          </main>
        </div>
      </div>

      {/* System Monitor Status Footer */}
      <SystemMonitorFooter
        isDark={isDark}
        isSimulating={isSimulating}
        isPaused={isPaused}
        simulationSpeed={simulationSpeed}
      />

      {/* System Monitor Right-Click Context Menu */}
      {contextMenu && (
        <SystemMonitorContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onCloseWindow={handleCloseWindow}
          onCloseMenu={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
