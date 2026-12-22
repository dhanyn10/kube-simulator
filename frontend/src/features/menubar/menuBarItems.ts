import {
  FileCode, Save, Upload, FolderOpen, BookOpen, Info, Bug,
  Activity, Bell, PlayCircle, Sliders, Terminal, FilePlus, Eye, Grid, RefreshCw, ScrollText
} from 'lucide-react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { DEFAULT_CANVAS_GRID_SIZE } from '@/features/canvas/layoutGeometry';
import type { MenuItem } from './menuBarDropdownHelpers';
import { saveResourceLayout } from './menuBarActions';

declare const BrowserOpenURL: (url: string) => void;

export type SettingsTabTarget = 'view' | 'canvas' | 'utilities' | 'logs';

export interface MenuBarActionCallbacks {
  readonly onExportYaml: () => void;
  readonly onImportFile: () => void;
  readonly onSave: () => void;
  readonly onSaveAs: () => void;
  readonly onOpenProjects: () => void;
  readonly onOpenScenarios: () => void;
  readonly onOpenAbout: () => void;
  readonly onOpenSettings: (tab?: SettingsTabTarget) => void;
  readonly onNewArchitecture?: () => void;
}

interface MenuBarMenu {
  readonly label: string;
  readonly items: MenuItem[];
}

interface MenuBarItemsContext extends MenuBarActionCallbacks {
  readonly colorMode: 'dark' | 'light';
  readonly currentProject: { id?: number; name?: string } | null;
  readonly nodes: any[];
  readonly edges: any[];
  readonly isSidebarVisible: boolean;
  readonly isRightSidebarVisible: boolean;
  readonly isHistoryViewOpen: boolean;
  readonly isTerminalOpen: boolean;
  readonly isAdminAuthenticated: boolean;
  readonly setMonitoringOpen: (open: boolean) => void;
  readonly setMonitoringDetached: (detached: boolean) => void;
  readonly setHistoryViewOpen: (open: boolean) => void;
  readonly setSidebarVisible: (visible: boolean) => void;
  readonly setRightSidebarVisible: (visible: boolean) => void;
  readonly setLogModalOpen: (open: boolean) => void;
  readonly setTerminalOpen: (open: boolean) => void;
  readonly setTerminalCommandTreeModalOpen: (open: boolean) => void;
  readonly setResourceManagerOpen: (open: boolean) => void;
  readonly resetCanvasControlsVisibility: () => void;
  readonly setCanvasGridSize: (size: number) => void;
}

const buildFileMenuItems = (ctx: MenuBarItemsContext): MenuItem[] => [
  {
    label: 'New Architecture',
    icon: FilePlus,
    onClick: () => {
      if (ctx.onNewArchitecture) {
        ctx.onNewArchitecture();
      } else {
        useFlowStore.setState({ nodes: [], edges: [], currentProject: null, lastSavedSnapshot: '' });
      }
    },
    shortcut: 'Ctrl+N',
  },
  { label: 'Open Project...', icon: FolderOpen, onClick: ctx.onOpenProjects, shortcut: 'Ctrl+O' },
  { label: 'Save', icon: Save, onClick: ctx.onSave, shortcut: 'Ctrl+S' },
  { label: 'Save As...', icon: Save, onClick: ctx.onSaveAs, shortcut: 'Ctrl+Shift+S' },
  { type: 'separator' },
  { label: 'Import File...', icon: Upload, onClick: ctx.onImportFile },
  { label: 'Export YAML', icon: FileCode, onClick: ctx.onExportYaml },
];

const buildResourceMenuItems = (ctx: MenuBarItemsContext): MenuItem[] => [
  { label: 'Resource Manager', icon: FolderOpen, onClick: () => ctx.setResourceManagerOpen(true) },
  { label: 'Terminal Commands', icon: Terminal, onClick: () => ctx.setTerminalCommandTreeModalOpen(true) },
  { type: 'separator' },
  { label: 'Scenarios', icon: BookOpen, onClick: ctx.onOpenScenarios },
  { type: 'separator' },
  {
    label: 'Save Resource Layout',
    icon: Save,
    onClick: () => {
      void saveResourceLayout(ctx.currentProject, ctx.nodes, ctx.edges, ctx.onOpenProjects);
    }
  },
];

const buildViewMenuItems = (ctx: MenuBarItemsContext): MenuItem[] => {
  const items: MenuItem[] = [
    {
      label: 'System Monitor',
      icon: Activity,
      onClick: () => {
        void getBackendGateway().openSimulationWindow();
        ctx.setMonitoringDetached(true);
        ctx.setMonitoringOpen(true);
      }
    },
    {
      label: 'Components',
      checked: ctx.isSidebarVisible,
      onClick: () => ctx.setSidebarVisible(!ctx.isSidebarVisible)
    },
    {
      label: 'Configuration Sidebar',
      checked: ctx.isRightSidebarVisible && !ctx.isHistoryViewOpen,
      onClick: () => {
        if (ctx.isHistoryViewOpen) {
          ctx.setHistoryViewOpen(false);
        } else {
          ctx.setRightSidebarVisible(!ctx.isRightSidebarVisible);
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Logs',
      icon: Bell,
      onClick: () => ctx.setLogModalOpen(true)
    },
    {
      label: 'History',
      icon: Sliders,
      onClick: () => {
        if (!ctx.isRightSidebarVisible) {
          ctx.setRightSidebarVisible(true);
        }
        ctx.setHistoryViewOpen(true);
      }
    },
    {
      label: 'Terminal',
      icon: Terminal,
      onClick: () => ctx.setTerminalOpen(!ctx.isTerminalOpen)
    },
  ];

  if (ctx.isAdminAuthenticated) {
    items.push(
      { type: 'separator' },
      {
        label: 'Open DevTools',
        icon: Terminal,
        onClick: () => {
          void getBackendGateway().openDevTools();
        }
      }
    );
  }

  items.push(
    { type: 'separator' },
    {
      label: 'Reset Layout',
      icon: RefreshCw,
      onClick: () => {
        ctx.setHistoryViewOpen(false);
        ctx.setSidebarVisible(true);
        ctx.setRightSidebarVisible(true);
        ctx.setMonitoringOpen(false);
        ctx.setTerminalOpen(false);
        ctx.resetCanvasControlsVisibility();
        ctx.setCanvasGridSize(DEFAULT_CANVAS_GRID_SIZE);
      }
    }
  );

  return items;
};

const buildSettingsMenuItems = (ctx: MenuBarItemsContext): MenuItem[] => [
  { label: 'View', icon: Eye, onClick: () => ctx.onOpenSettings('view') },
  { label: 'Canvas', icon: Grid, onClick: () => ctx.onOpenSettings('canvas') },
  { label: 'Utilities', icon: Sliders, onClick: () => ctx.onOpenSettings('utilities') },
  { label: 'Logs', icon: ScrollText, onClick: () => ctx.onOpenSettings('logs') },
];

const buildHelpMenuItems = (ctx: MenuBarItemsContext): MenuItem[] => [
  {
    label: 'Take a Tour',
    icon: PlayCircle,
    onClick: () => {
      void import('./tour').then(({ startTour }) => startTour(ctx.colorMode));
    },
  },
  { label: 'About', icon: Info, onClick: ctx.onOpenAbout },
  { label: 'Report Issue', icon: Bug, onClick: () => BrowserOpenURL('https://github.com/dhanyn10/kube-simulator/issues') },
];

/**
 * Builds the complete application menu bar item tree.
 */
export const buildMenuItems = (ctx: MenuBarItemsContext): MenuBarMenu[] => [
  { label: 'File', items: buildFileMenuItems(ctx) },
  { label: 'Resource', items: buildResourceMenuItems(ctx) },
  { label: 'View', items: buildViewMenuItems(ctx) },
  { label: 'Settings', items: buildSettingsMenuItems(ctx) },
  { label: 'Help', items: buildHelpMenuItems(ctx) },
];
