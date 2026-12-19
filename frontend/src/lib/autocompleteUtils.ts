/**
 * Center the active item in a scrollable autocomplete dropdown container using smooth scrolling transition.
 *
 * Requirements:
 * - When moving to another item, center it vertically in the dropdown viewport with smooth transition.
 * - Except for items at the top end (index 0) or bottom end (last index) of the list.
 *
 * @param container - The scrollable dropdown container element
 * @param selectedIndex - Index of the currently active/hovered item
 * @param totalItems - Total count of items in the dropdown
 */
export const centerDropdownItem = (
  container: HTMLDivElement | null,
  selectedIndex: number,
  totalItems: number
): void => {
  if (!container || totalItems <= 0) return;

  const activeItem = container.querySelector(`[data-item-index="${selectedIndex}"]`) as HTMLElement | null;
  if (!activeItem) return;

  const maxScroll = container.scrollHeight - container.clientHeight;
  let targetTop: number;

  if (selectedIndex === 0) {
    targetTop = 0;
  } else if (selectedIndex === totalItems - 1) {
    targetTop = Math.max(0, maxScroll);
  } else {
    const itemRect = activeItem.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const itemTopRelativeToContainer = itemRect.top - containerRect.top + container.scrollTop;
    const itemCenter = itemTopRelativeToContainer + itemRect.height / 2;
    const calculatedTarget = itemCenter - container.clientHeight / 2;
    targetTop = Math.max(0, Math.min(maxScroll, calculatedTarget));
  }

  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  } else {
    container.scrollTop = targetTop;
  }
};

export interface PopupLayoutInput {
  containerRect: { top: number; bottom: number; width: number };
  popupHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredWidth?: number;
}

export interface PopupLayout {
  placement: 'above' | 'below';
  width: number;
}

/**
 * Resolves adaptive placement and width for the terminal autocomplete popup.
 * Prefers above the input, flips below when above lacks room and below has more
 * space, and clamps width to the container and viewport.
 */
export const resolvePopupLayout = ({
  containerRect,
  popupHeight,
  viewportWidth,
  viewportHeight,
  preferredWidth = 420,
}: PopupLayoutInput): PopupLayout => {
  const gap = 8;
  const horizontalMargin = 16;
  const viewportMargin = 32;

  const spaceAbove = containerRect.top - gap;
  const spaceBelow = viewportHeight - containerRect.bottom - gap;
  const placement: PopupLayout['placement'] = spaceAbove >= popupHeight || spaceAbove >= spaceBelow
    ? 'above'
    : 'below';

  const containerAvailable = containerRect.width > 0
    ? containerRect.width - horizontalMargin
    : preferredWidth;
  const viewportAvailable = Math.max(0, viewportWidth - viewportMargin);
  const width = Math.max(0, Math.min(preferredWidth, containerAvailable, viewportAvailable));

  return { placement, width };
};
