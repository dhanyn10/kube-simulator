import {
  MenuItem,
  MenuBarDropdownProps,
  hasIconsOrCheckmarks,
  getDropdownTriggerClasses,
  resolveNextActiveMenu,
  executeMenuItemClick,
} from './menuBarDropdownHelpers';

/**
 * State and handlers for a single menu bar dropdown (File, View, Help, ...).
 *
 * @param props - Menu definition plus the active menu label, its setter, the
 * color mode, and the parent menu-click callback.
 * @returns Whether this menu is open, the dark-mode flag, computed trigger
 * classes, whether any item has an icon or checkmark, and the header/mouse-enter/
 * item-click handlers.
 * @remarks Hovering only switches menus while another menu is already open, and
 * clicking an item closes the dropdown after its action runs.
 */
export const useMenuBarDropdown = ({
  menu,
  activeMenu,
  setActiveMenu,
  colorMode,
  onMenuClick,
}: MenuBarDropdownProps) => {
  const isOpen = activeMenu === menu.label;
  const isDark = colorMode === 'dark';
  const hasIconsOrChecks = hasIconsOrCheckmarks(menu.items);
  const buttonClasses = getDropdownTriggerClasses(isOpen, isDark);

  const handleHeaderClick = () => {
    const nextActive = resolveNextActiveMenu(menu.label, activeMenu, onMenuClick);
    setActiveMenu(nextActive);
  };

  const handleMouseEnter = () => {
    if (activeMenu) {
      setActiveMenu(menu.label);
    }
  };

  const handleItemClick = (item: MenuItem) => {
    executeMenuItemClick(item, () => setActiveMenu(null));
  };

  return {
    isOpen,
    isDark,
    buttonClasses,
    hasIconsOrChecks,
    handleHeaderClick,
    handleMouseEnter,
    handleItemClick,
  };
};
