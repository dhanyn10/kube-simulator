/** Applies a zoom change while preserving the horizontal center of the viewport. */
export const applyAnchoredZoom = (
  container: HTMLDivElement | null,
  nextZoom: number,
  commit: (zoom: number) => void
): void => {
  if (!container) {
    commit(nextZoom);
    return;
  }

  const oldWidth = container.scrollWidth;
  const centerRatio = oldWidth > 0
    ? (container.scrollLeft + container.clientWidth / 2) / oldWidth
    : 0.5;
  commit(nextZoom);

  const reposition = () => {
    const nextWidth = container.scrollWidth;
    if (nextWidth > 0) {
      container.scrollLeft = Math.max(0, centerRatio * nextWidth - container.clientWidth / 2);
    }
  };

  if (typeof globalThis.requestAnimationFrame === 'function') {
    globalThis.requestAnimationFrame(reposition);
  } else {
    globalThis.setTimeout(reposition, 16);
  }
};
