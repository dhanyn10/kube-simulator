import { Node } from '@xyflow/react';
import { getPodMinimumSize } from '@/features/canvas/podSizing';

/** Reads the measured DOM size of a rendered React Flow node. */
export const getDomMeasuredNodeSize = (nodeId: string | undefined): { width: number; height: number } => {
  if (!nodeId || globalThis.document === undefined) {
    return { width: 0, height: 0 };
  }
  const el = globalThis.document.querySelector(`.react-flow__node[data-id="${nodeId}"]`) as HTMLElement | null;
  if (!el) return { width: 0, height: 0 };
  const child = el.firstElementChild as HTMLElement | null;
  const target = child || el;
  return {
    width: Math.max(target.offsetWidth || 0, el.offsetWidth || 0),
    height: Math.max(target.offsetHeight || 0, el.offsetHeight || 0),
  };
};

const getServiceDefaultSize = (node: Node): { width: number; height: number } => {
  const isLbOrNodePort = node.data?.serviceType === 'LoadBalancer' || node.data?.serviceType === 'NodePort';
  const rawHeight = Math.max(node.height || 0, node.measured?.height || 0, Number(node.style?.height) || 0);
  if (rawHeight > 0 && rawHeight !== 88) {
    return { width: 150, height: rawHeight };
  }
  return { width: 150, height: isLbOrNodePort ? 200 : 180 };
};

/** Resolves the effective size of a node from measured, stored, and fallback values. */
export const getEffectiveSize = (node: Node) => {
  const domSize = getDomMeasuredNodeSize(node.id);
  const styleW = Number(node.style?.width) || 0;
  const styleH = Number(node.style?.height) || 0;

  if (node.type === 'Pod') {
    const minSize = getPodMinimumSize(node.data);
    return {
      width: Math.max(node.width || 0, node.measured?.width || 0, styleW, domSize.width, minSize.width),
      height: Math.max(node.height || 0, node.measured?.height || 0, styleH, domSize.height, minSize.height)
    };
  }
  const getDefaultSize = (type: string | undefined) => {
    if (type === 'Deployment' || type === 'StatefulSet' || type === 'ReplicaSet') return { width: 320, height: 160 };
    if (type === 'Namespace') return { width: 600, height: 400 };
    if (type === 'Service') return getServiceDefaultSize(node);
    if (type === 'ResourceLimit') return { width: 168, height: 176 };
    if (type === 'HPA') return { width: 168, height: 236 };
    if (type === 'VPA') return { width: 168, height: 180 };
    if (type === 'Role') return { width: 168, height: 180 };
    if (type === 'PVC') return { width: 168, height: 146 };
    return { width: 160, height: 80 };
  };

  const { width: defaultWidth, height: defaultHeight } = getDefaultSize(node.type);
  return {
    width: Math.max(node.width || 0, node.measured?.width || 0, styleW, domSize.width, defaultWidth),
    height: Math.max(node.height || 0, node.measured?.height || 0, styleH, domSize.height, defaultHeight)
  };
};
