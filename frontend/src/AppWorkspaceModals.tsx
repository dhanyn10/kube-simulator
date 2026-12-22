import { lazy, Suspense } from 'react';
import { ContextMenu } from '@/features/ui';

const LazyYamlModal = lazy(() =>
  import('@/features/manifest/YamlModal').then((module) => ({ default: module.YamlModal }))
);
const LazyScenarioModal = lazy(() =>
  import('@/features/modals/ScenarioModal').then((module) => ({ default: module.ScenarioModal }))
);
const LazyAboutDialog = lazy(() => import('@/features/modals/AboutDialog'));
const LazySettingsModal = lazy(() =>
  import('@/features/modals/SettingsModal').then((module) => ({ default: module.SettingsModal }))
);
const LazySaveModal = lazy(() =>
  import('@/features/layout/SaveModal').then((module) => ({ default: module.SaveModal }))
);
const LazyFileBackstageView = lazy(() =>
  import('@/features/layout/FileBackstageView').then((module) => ({ default: module.FileBackstageView }))
);

type SettingsInitialTab = 'view' | 'canvas' | 'utilities' | 'logs';

interface AppWorkspaceModalsProps {
  isYamlOpen: boolean;
  setIsYamlOpen: (open: boolean) => void;
  yamlContent: string;
  colorMode: 'dark' | 'light';
  isScenarioOpen: boolean;
  setIsScenarioOpen: (open: boolean) => void;
  contextMenu: { x: number; y: number } | null;
  setContextMenu: (menu: { x: number; y: number } | null) => void;
  handleExport: () => void;
  onDeleteSelected: () => void;
  isAboutDialogOpen: boolean;
  setIsAboutDialogOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  settingsInitialTab: SettingsInitialTab;
  isSaveModalOpen: boolean;
  setIsSaveModalOpen: (open: boolean) => void;
  isFileBackstageOpen: boolean;
  setIsFileBackstageOpen: (open: boolean) => void;
  handleExportFile: () => void;
  handleImportFile: () => void;
}

export function AppWorkspaceModals(props: Readonly<AppWorkspaceModalsProps>) {
  const {
    isYamlOpen, setIsYamlOpen, yamlContent, colorMode,
    isScenarioOpen, setIsScenarioOpen,
    contextMenu, setContextMenu, handleExport, onDeleteSelected,
    isAboutDialogOpen, setIsAboutDialogOpen,
    isSettingsOpen, setIsSettingsOpen, settingsInitialTab,
    isSaveModalOpen, setIsSaveModalOpen,
    isFileBackstageOpen, setIsFileBackstageOpen, handleExportFile, handleImportFile,
  } = props;

  return (
    <>
      {isYamlOpen && (
        <Suspense fallback={null}>
          <LazyYamlModal
            content={yamlContent}
            colorMode={colorMode}
            onClose={() => setIsYamlOpen(false)}
          />
        </Suspense>
      )}

      {isScenarioOpen && (
        <Suspense fallback={null}>
          <LazyScenarioModal isOpen onClose={() => setIsScenarioOpen(false)} />
        </Suspense>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onInspect={handleExport}
          onDelete={onDeleteSelected}
        />
      )}

      {isAboutDialogOpen && (
        <Suspense fallback={null}>
          <LazyAboutDialog isOpen onClose={() => setIsAboutDialogOpen(false)} />
        </Suspense>
      )}

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <LazySettingsModal
            isOpen
            initialTab={settingsInitialTab}
            onClose={() => setIsSettingsOpen(false)}
          />
        </Suspense>
      )}

      {isSaveModalOpen && (
        <Suspense fallback={null}>
          <LazySaveModal
            isOpen
            onClose={() => setIsSaveModalOpen(false)}
            onSaveAs={handleExportFile}
          />
        </Suspense>
      )}

      {isFileBackstageOpen && (
        <Suspense fallback={null}>
          <LazyFileBackstageView
            isOpen
            onClose={() => setIsFileBackstageOpen(false)}
            onSaveAs={handleExportFile}
            onImportFile={handleImportFile}
            onExportYaml={handleExport}
          />
        </Suspense>
      )}
    </>
  );
}
