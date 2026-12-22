import { HistoryPanel } from '@/features/monitoring/HistoryPanel';
import { classNames } from '@/lib/utils';
import { SidebarContextMenu } from '@/features/ui/SidebarContextMenu';
import { useRightSidebar } from './useRightSidebar';
import { CanvasWidgetsPanel } from './CanvasWidgetsPanel';
import { SettingsPanel } from './SettingsPanel';
import { SidebarTabBar } from './SidebarTabBar';

export { CanvasWidgetsPanel } from './CanvasWidgetsPanel';
export { SettingsPanel } from './SettingsPanel';
export { SidebarTabBar } from './SidebarTabBar';

/**
 * Right sidebar container: hosts the tab bar + content (SettingsPanel/CanvasWidgetsPanel),
 * with height adjustments for open terminal and detached mode.
 *
 * @param props - `{ onExportYaml, isDetached? }`.
 * @returns Right sidebar JSX.
 */
export const RightSidebar = ({ onExportYaml, isDetached = false }: { onExportYaml: () => void; isDetached?: boolean }) => {
  const {
    colorMode,
    toggleColorMode,
    isTerminalOpen,
    isTerminalDetached,
    nodes,
    selectedNode,
    selectedEdge,
    isElementSelected,
    activeTab,
    handleTabChange,
    isCanvasDropdownOpen,
    setIsCanvasDropdownOpen,
    canvasDropdownRef,
    visibleWidgets,
    toggleWidget,
    canvasWidgets,
    contextMenu,
    handleContextMenu,
    closeContextMenu,
    handleCloseSidebar,
    handleDetachSidebar,
  } = useRightSidebar();

  return (
    <div
      id="right-sidebar"
      onContextMenu={handleContextMenu}
      className={classNames(
        "right-sidebar-container relative transition-all duration-300",
        isDetached ? "w-full h-full border-0" : "w-72 border-l",
        colorMode === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200",
        !isDetached && (isTerminalOpen && !isTerminalDetached ? "h-[calc(100vh-2.5rem-16rem)]" : "h-[calc(100vh-2.5rem)]")
      )}
    >
      {contextMenu && (
        <SidebarContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          colorMode={colorMode}
          toggleColorMode={toggleColorMode}
          onDetachSidebar={isDetached ? undefined : handleDetachSidebar}
          onCloseSidebar={handleCloseSidebar}
          onCloseContextMenu={closeContextMenu}
          testId="right-sidebar-context-menu"
          changeThemeTestId="context-menu-change-theme"
          detachTestId="right-sidebar-detach"
          closeTestId="context-menu-close-sidebar"
        />
      )}
      <SidebarTabBar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        isCanvasDropdownOpen={isCanvasDropdownOpen}
        setIsCanvasDropdownOpen={setIsCanvasDropdownOpen}
        canvasDropdownRef={canvasDropdownRef}
        canvasWidgets={canvasWidgets}
        visibleWidgets={visibleWidgets}
        toggleWidget={toggleWidget}
        onExportYaml={onExportYaml}
        onDetachSidebar={isDetached ? undefined : handleDetachSidebar}
        colorMode={colorMode}
      />

      {/* Content Area */}
      <div className="right-sidebar-content-area custom-scrollbar">
        {activeTab === 'history' && (
          <div className="p-0 h-full flex flex-col">
            <HistoryPanel colorMode={colorMode} />
          </div>
        )}
        {activeTab === 'canvas' && (
          <CanvasWidgetsPanel
            nodes={nodes}
            colorMode={colorMode}
            visibleWidgets={visibleWidgets}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsPanel
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            isElementSelected={isElementSelected}
            colorMode={colorMode}
          />
        )}
      </div>
    </div>
  );
};
