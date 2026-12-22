import { YamlModal } from '@/features/manifest';
import { ContextMenu } from '@/features/ui';
import { SaveModal, FileBackstageView } from '@/features/layout';
import {
  ScenarioModal,
  AboutDialog,
  SettingsModal,
} from '@/features/modals';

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
        <YamlModal
          content={yamlContent}
          colorMode={colorMode}
          onClose={() => setIsYamlOpen(false)}
        />
      )}

      <ScenarioModal isOpen={isScenarioOpen} onClose={() => setIsScenarioOpen(false)} />

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onInspect={handleExport}
          onDelete={onDeleteSelected}
        />
      )}

      <AboutDialog isOpen={isAboutDialogOpen} onClose={() => setIsAboutDialogOpen(false)} />

      <SettingsModal
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setIsSettingsOpen(false)}
      />

      <SaveModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onSaveAs={handleExportFile}
      />

      <FileBackstageView
        isOpen={isFileBackstageOpen}
        onClose={() => setIsFileBackstageOpen(false)}
        onSaveAs={handleExportFile}
        onImportFile={handleImportFile}
        onExportYaml={handleExport}
      />
    </>
  );
}
