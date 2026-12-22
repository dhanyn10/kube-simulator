import React, { useEffect, useState } from 'react';
import { centerDropdownItem, resolvePopupLayout, type PopupLayout } from '@/features/ui/autocompleteUtils';

const measurePopupLayout = (
  container: HTMLDivElement | null,
  popup: HTMLElement | null
): PopupLayout | null => {
  if (!container) return null;
  return resolvePopupLayout({
    containerRect: container.getBoundingClientRect(),
    popupHeight: popup?.offsetHeight || 240,
    viewportWidth: globalThis.innerWidth || 1024,
    viewportHeight: globalThis.innerHeight || 768,
  });
};

const createResizeObserver = (callback: () => void): ResizeObserver | null => {
  if (globalThis.ResizeObserver === undefined) return null;
  return new globalThis.ResizeObserver(callback);
};

const observeResizeTargets = (
  observer: ResizeObserver | null,
  popup: HTMLElement | null,
  container: HTMLDivElement | null
): void => {
  if (!observer) return;
  if (popup) observer.observe(popup);
  if (container) observer.observe(container);
};

/**
 * Measures and tracks the autocomplete popup placement/width relative to its container.
 */
export const useAdaptivePopupLayout = (
  showPopup: boolean,
  suggestionCount: number,
  containerRef: React.RefObject<HTMLDivElement>,
  popupRef: React.RefObject<HTMLUListElement>
): PopupLayout => {
  const [layout, setLayout] = useState<PopupLayout>({ placement: 'above', width: 420 });

  useEffect(() => {
    if (!showPopup) return;
    const updateLayout = () => {
      const nextLayout = measurePopupLayout(containerRef.current, popupRef.current);
      if (!nextLayout) return;
      setLayout(prev => (
        prev.placement === nextLayout.placement && prev.width === nextLayout.width ? prev : nextLayout
      ));
    };

    updateLayout();
    globalThis.addEventListener('resize', updateLayout);
    const observer = createResizeObserver(updateLayout);
    observeResizeTargets(observer, popupRef.current, containerRef.current);

    return () => {
      observer?.disconnect();
      globalThis.removeEventListener('resize', updateLayout);
    };
  }, [showPopup, suggestionCount, containerRef, popupRef]);

  return layout;
};

/**
 * Keeps the selected autocomplete item centered in the scrollable popup list.
 */
export const useCenteredDropdownItem = (
  isDropdownOpen: boolean,
  selectedIndex: number,
  suggestionCount: number,
  popupRef: React.RefObject<HTMLUListElement>
): void => {
  useEffect(() => {
    if (isDropdownOpen && popupRef.current) {
      centerDropdownItem(popupRef.current, selectedIndex, suggestionCount);
    }
  }, [isDropdownOpen, selectedIndex, suggestionCount, popupRef]);
};
