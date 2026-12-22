import { describe, it, expect, beforeEach, vi } from 'vitest';
import { centerDropdownItem, resolvePopupLayout } from '@/features/ui/autocompleteUtils';

describe('autocompleteUtils centerDropdownItem', () => {
  let container: HTMLDivElement;
  let items: HTMLDivElement[];

  beforeEach(() => {
    container = document.createElement('div');
    Object.defineProperty(container, 'clientHeight', { value: 100, configurable: true });
    Object.defineProperty(container, 'scrollHeight', { value: 300, configurable: true });
    container.scrollTop = 0;
    container.scrollTo = vi.fn(({ top }: ScrollToOptions) => {
      container.scrollTop = top ?? 0;
    });

    items = [];
    for (let i = 0; i < 6; i++) {
      const item = document.createElement('div');
      item.setAttribute('data-item-index', i.toString());
      Object.defineProperty(item, 'offsetHeight', { value: 50, configurable: true });
      Object.defineProperty(item, 'offsetTop', { value: i * 50, configurable: true });

      vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
        top: i * 50,
        bottom: (i + 1) * 50,
        left: 0,
        right: 100,
        width: 100,
        height: 50,
        x: 0,
        y: i * 50,
        toJSON: () => {},
      });

      container.appendChild(item);
      items.push(item);
    }

    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 100,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => {},
    });
  });

  it('scrolls to 0 with smooth behavior when selectedIndex is 0 (top end item)', () => {
    container.scrollTop = 50;
    centerDropdownItem(container, 0, 6);
    expect(container.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(container.scrollTop).toBe(0);
  });

  it('scrolls to maxScroll with smooth behavior when selectedIndex is the last item (bottom end item)', () => {
    centerDropdownItem(container, 5, 6);
    expect(container.scrollTo).toHaveBeenCalledWith({ top: 200, behavior: 'smooth' });
    expect(container.scrollTop).toBe(200); // 300 - 100 = 200
  });

  it('centers middle items vertically with smooth scroll behavior', () => {
    // For item 2 (top 100, height 50, center = 125):
    // targetScroll = 125 - 100 / 2 = 75
    centerDropdownItem(container, 2, 6);
    expect(container.scrollTo).toHaveBeenCalledWith({ top: 75, behavior: 'smooth' });
    expect(container.scrollTop).toBe(75);
  });

  it('handles null or invalid parameters safely and handles missing target item element', () => {
    expect(() => centerDropdownItem(null, 0, 5)).not.toThrow();
    expect(() => centerDropdownItem(container, -1, 0)).not.toThrow();

    // Target item element missing in container
    expect(() => centerDropdownItem(container, 99, 100)).not.toThrow();
  });
});

describe('autocompleteUtils resolvePopupLayout', () => {
  it('prefers above when there is enough room and clamps width to the viewport/container', () => {
    const layout = resolvePopupLayout({
      containerRect: { top: 700, bottom: 740, width: 300 },
      popupHeight: 240,
      viewportWidth: 800,
      viewportHeight: 768,
    });
    expect(layout).toEqual({ placement: 'above', width: 284 });
  });

  it('flips below when above lacks room and below has more space', () => {
    const layout = resolvePopupLayout({
      containerRect: { top: 100, bottom: 140, width: 800 },
      popupHeight: 240,
      viewportWidth: 800,
      viewportHeight: 768,
    });
    expect(layout).toEqual({ placement: 'below', width: 420 });
  });

  it('never exceeds viewport width or preferred width', () => {
    expect(resolvePopupLayout({
      containerRect: { top: 400, bottom: 440, width: 1000 },
      popupHeight: 240,
      viewportWidth: 300,
      viewportHeight: 768,
    }).width).toBe(268);

    expect(resolvePopupLayout({
      containerRect: { top: 400, bottom: 440, width: 0 },
      popupHeight: 240,
      viewportWidth: 1024,
      viewportHeight: 768,
      preferredWidth: 360,
    })).toEqual({ placement: 'above', width: 360 });
  });
});
