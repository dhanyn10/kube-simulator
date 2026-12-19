import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { calculateFitViewport, DEFAULT_FIT_MAX_ZOOM, DEFAULT_FIT_MIN_ZOOM, DEFAULT_FIT_PADDING } from '@/lib/layoutGeometry';

interface FitViewOptions {
  padding?: number;
  duration?: number;
  maxZoom?: number;
  minZoom?: number;
}

/**
 * Hook exposing `customFitView`: computes an explicit bounding box over canvas nodes
 * using absolute positions and measured/type-fallback sizes, then calls React Flow's
 * `setViewport`. Falls back to the built-in `fitView` when the renderer container or
 * viewport calculation is unavailable.
 *
 * @returns Object containing the `customFitView` callback.
 */
export const useFitView = () => {
  const { getNodes, setViewport, fitView: rfFitView } = useReactFlow();

  const customFitView = useCallback(({
    padding = DEFAULT_FIT_PADDING,
    duration = 800,
    maxZoom = DEFAULT_FIT_MAX_ZOOM,
    minZoom = DEFAULT_FIT_MIN_ZOOM,
  }: FitViewOptions = {}) => {
    const nodes = getNodes();
    if (nodes.length === 0) return;

    const containerElement = document.querySelector('.react-flow__renderer');
    if (!containerElement) {
      void rfFitView({ padding, duration, maxZoom, minZoom });
      return;
    }

    const { width: containerWidth, height: containerHeight } = containerElement.getBoundingClientRect();
    const viewport = calculateFitViewport(nodes, containerWidth, containerHeight, { padding, maxZoom, minZoom });
    if (!viewport) {
      void rfFitView({ padding, duration, maxZoom, minZoom });
      return;
    }

    void setViewport(viewport, { duration });
  }, [getNodes, setViewport, rfFitView]);

  return customFitView;
};
