import React from 'react';
import { cn } from '@/lib/utils';
import { WindowControls } from '@/components/Layout/WindowControls';
import { BackstageSidebar } from '@/components/Layout/BackstageSidebar';
import { BackstageHomeTab } from '@/components/Layout/BackstageHomeTab';
import { BackstageSettingsTab } from '@/components/Layout/BackstageSettingsTab';
import { BackstageContextMenu } from '@/components/Layout/BackstageContextMenu';
import { useFileBackstageView } from '@/activities/layout/useFileBackstageView';

export interface FileBackstageViewProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSaveAs: () => void;
  readonly onImportFile: () => void;
  readonly onExportYaml: () => void;
}

/**
 * MS Word 2021 Style Fullscreen File Backstage View
 */
export const FileBackstageView: React.FC<FileBackstageViewProps> = ({
  isOpen,
  onClose,
  onSaveAs,
  onImportFile,
  onExportYaml,
}) => {
  const {
    colorMode,
    toggleColorMode,
    isSidebarVisible,
    isRightSidebarVisible,
    isMonitoringOpen,
    isAutofocusEnabled,
    isAutosaveEnabled,
    isTerminalAutoOpenOnPlay,
    setSidebarVisible,
    setRightSidebarVisible,
    setMonitoringOpen,
    toggleAutofocus,
    toggleAutosave,
    toggleTerminalAutoOpenOnPlay,
    canvasBgVariant,
    canvasBgColor,
    canvasBgOpacity,
    canvasGridSize,
    canvasControlVisibility,
    setCanvasBgVariant,
    setCanvasBgColor,
    setCanvasBgOpacity,
    setCanvasGridSize,
    setCanvasControlVisible,
    resetCanvasControlsVisibility,
    activeTab,
    setActiveTab,
    isSettingsExpanded,
    setIsSettingsExpanded,
    newProjectName,
    setNewProjectName,
    recentFiles,
    isLoading,
    contextMenu,
    setContextMenu,
    contextMenuRef,
    isCanvasEmpty,
    currentProject,
    handleRowContextMenu,
    handleQuickSaveCurrent,
    handleRestore,
    handleDeleteFile,
    handleOpenFolder,
  } = useFileBackstageView({ isOpen, onClose });

  if (!isOpen) return null;

  return (
    <div
      data-testid="file-backstage-view"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, item: null });
      }}
      className={cn(
        "backstage-view-container animate-in fade-in zoom-in-95 duration-150",
        colorMode === 'dark' ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
      )}
    >
      {/* OS Window Controls - Positioned at top right edge of application window */}
      <div className="absolute top-0 right-0 z-50">
        <WindowControls colorMode={colorMode} />
      </div>

      {/* MS Word Left Sidebar */}
      <BackstageSidebar
        colorMode={colorMode}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isSettingsExpanded={isSettingsExpanded}
        setIsSettingsExpanded={setIsSettingsExpanded}
        isCanvasEmpty={isCanvasEmpty}
        onClose={onClose}
        onQuickSaveCurrent={handleQuickSaveCurrent}
        onSaveAs={onSaveAs}
        onImportFile={onImportFile}
        onExportYaml={onExportYaml}
        toggleColorMode={toggleColorMode}
      />

      {/* Main Backstage Content Panel */}
      <div className="flex-1 overflow-y-auto p-8 custom-scrollbar relative">
        <div className="max-w-4xl mx-auto space-y-6 pt-2">

          {/* TAB 1: HOME & RECENT FILES */}
          {activeTab === 'home' && (
            <BackstageHomeTab
              colorMode={colorMode}
              isAutosaveEnabled={isAutosaveEnabled}
              toggleAutosave={toggleAutosave}
              newProjectName={newProjectName}
              setNewProjectName={setNewProjectName}
              isCanvasEmpty={isCanvasEmpty}
              currentProjectId={currentProject?.id}
              recentFiles={recentFiles}
              isLoading={isLoading}
              activeContextItem={contextMenu?.item}
              handleQuickSaveCurrent={handleQuickSaveCurrent}
              onClose={onClose}
              onSaveAs={onSaveAs}
              handleRowContextMenu={handleRowContextMenu}
              handleRestoreFile={handleRestore}
            />
          )}

          {/* TAB 2 & 3: SETTINGS VIEW / CANVAS */}
          {activeTab.startsWith('settings-') && (
            <BackstageSettingsTab
              activeTab={activeTab}
              colorMode={colorMode}
              isSidebarVisible={isSidebarVisible}
              isRightSidebarVisible={isRightSidebarVisible}
              isMonitoringOpen={isMonitoringOpen}
              isAutofocusEnabled={isAutofocusEnabled}
              isTerminalAutoOpenOnPlay={isTerminalAutoOpenOnPlay}
              canvasBgVariant={canvasBgVariant}
              canvasBgColor={canvasBgColor}
              canvasBgOpacity={canvasBgOpacity}
              canvasGridSize={canvasGridSize}
              canvasControlVisibility={canvasControlVisibility}
              setSidebarVisible={setSidebarVisible}
              setRightSidebarVisible={setRightSidebarVisible}
              setMonitoringOpen={setMonitoringOpen}
              toggleAutofocus={toggleAutofocus}
              toggleTerminalAutoOpenOnPlay={toggleTerminalAutoOpenOnPlay}
              setCanvasBgVariant={setCanvasBgVariant}
              setCanvasBgColor={setCanvasBgColor}
              setCanvasBgOpacity={setCanvasBgOpacity}
              setCanvasGridSize={setCanvasGridSize}
              setCanvasControlVisible={setCanvasControlVisible}
              resetCanvasControlsVisibility={resetCanvasControlsVisibility}
            />
          )}

        </div>
      </div>

      {/* Profile Context Menu */}
      <BackstageContextMenu
        contextMenu={contextMenu}
        contextMenuRef={contextMenuRef}
        colorMode={colorMode}
        toggleColorMode={toggleColorMode}
        setContextMenu={setContextMenu}
        handleRestoreFile={handleRestore}
        handleDeleteFile={handleDeleteFile}
        handleOpenFolder={handleOpenFolder}
        onClose={onClose}
      />
    </div>
  );
};
