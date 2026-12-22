import type { BackstageTab } from './fileBackstageTypes';

/**
 * Compute style classes for backstage tabs to avoid nested ternaries
 */
export const getBackstageTabClass = (
  tabName: BackstageTab,
  activeTab: BackstageTab,
  colorMode: 'dark' | 'light'
): string => {
  const isActive = activeTab === tabName;
  const isDark = colorMode === 'dark';

  if (isActive) {
    if (isDark) return "bg-blue-600 text-white";
    return "bg-white text-blue-900 font-extrabold shadow-md";
  }
  if (isDark) return "text-slate-300 hover:bg-slate-800/80";
  return "text-blue-100 hover:bg-white/10";
};

/**
 * Compute style classes for settings submenu items to avoid nested ternaries
 */
export const getSettingsSubmenuClass = (
  tabName: BackstageTab,
  activeTab: BackstageTab,
  colorMode: 'dark' | 'light'
): string => {
  const isActive = activeTab === tabName;
  const isDark = colorMode === 'dark';

  if (isActive) {
    if (isDark) return "bg-blue-600 text-white";
    return "bg-white text-blue-900 shadow-sm";
  }
  if (isDark) return "text-slate-400 hover:text-white";
  return "text-blue-100 hover:bg-white/10";
};

/**
 * Compute style classes for table row based on autosave and dark mode to avoid nested ternaries
 */
export const getTableRowClass = (isAutosave: boolean, isDark: boolean): string => {
  if (isAutosave) {
    if (isDark) return "backstage-table-row-autosave-dark";
    return "backstage-table-row-autosave-light";
  }
  if (isDark) return "backstage-table-row-normal-dark";
  return "backstage-table-row-normal-light";
};

/**
 * Compute style classes for backstage sidebar container
 */
export const getSidebarContainerClass = (isDark: boolean): string => {
  if (isDark) return "backstage-sidebar-dark";
  return "backstage-sidebar-light";
};

/**
 * Compute style classes for backstage back button
 */
export const getBackButtonClass = (isDark: boolean): string => {
  if (isDark) return "backstage-btn-back-dark";
  return "backstage-btn-back-light";
};

/**
 * Compute style classes for home item button
 */
export const getHomeItemClass = (activeTab: BackstageTab, isDark: boolean): string => {
  const base = "backstage-nav-btn";
  if (activeTab === 'home') {
    if (isDark) return `${base} backstage-item-active-dark`;
    return `${base} backstage-item-active-light`;
  }
  if (isDark) return `${base} backstage-item-inactive-dark`;
  return `${base} backstage-item-inactive-light`;
};

/**
 * Compute style classes for action buttons (Save, Import, Save As, Export)
 */
export const getActionButtonClass = (isDark: boolean): string => {
  const base = "backstage-nav-btn";
  if (isDark) return `${base} backstage-item-inactive-dark`;
  return `${base} backstage-item-inactive-light`;
};

/**
 * Compute style classes for Settings accordion trigger button
 */
export const getSettingsButtonClass = (activeTab: BackstageTab, isDark: boolean): string => {
  if (activeTab.startsWith('settings-')) {
    if (isDark) return "backstage-settings-active-dark";
    return "backstage-settings-active-light";
  }
  if (isDark) return "backstage-settings-inactive-dark";
  return "backstage-settings-inactive-light";
};

/**
 * Compute style classes for Settings submenu options
 */
export const getSubmenuItemClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) {
    if (isDark) return "backstage-submenu-active-dark";
    return "backstage-submenu-active-light";
  }
  if (isDark) return "backstage-submenu-inactive-dark";
  return "backstage-submenu-inactive-light";
};

/**
 * Compute style classes for Theme toggle button
 */
export const getThemeToggleClass = (isDark: boolean): string => {
  if (isDark) return "backstage-theme-toggle-dark";
  return "backstage-theme-toggle-light";
};

/**
 * Compute background class for Autosave toggle switch button
 */
export const getAutosaveSwitchBgClass = (isAutosaveEnabled: boolean, isDark: boolean): string => {
  if (isAutosaveEnabled) return "bg-emerald-500";
  if (isDark) return "bg-slate-700";
  return "bg-slate-300";
};

/**
 * Compute style classes for Save modal table row by delegating to getTableRowClass
 */
export const getSaveRowBgClass = (isAutosave: boolean, isDark: boolean): string => {
  return getTableRowClass(isAutosave, isDark);
};

/**
 * Determine active header profile name for Save Modal
 */
export const getHeaderProfileName = (
  currentProject: { name: string } | null,
  newProjectName: string
): string => {
  if (currentProject) return currentProject.name;
  if (newProjectName) return newProjectName;
  return 'Auto-Saved Profile';
};
