import { K8sResourceType } from '@/types';

/** Sidebar item types that behave as attachable accessory drags. */
export const ATTACH_DRAG_TYPES: ReadonlySet<K8sResourceType> = new Set<K8sResourceType>([
  'Role',
  'ConfigMap',
  'Secret',
  'HPA',
  'VPA',
  'ResourceLimit',
]);

/** Node types that highlight as compatible drop targets while dragging an attached resource. */
export const ROLE_DRAG_COMPATIBLE_TYPES: readonly string[] = [
  'Pod',
  'Deployment',
  'StatefulSet',
  'Service',
  'Namespace',
  'Ingress',
  'HPA',
  'PVC',
];

const ROLE_DRAG_COMPATIBLE_SET = new Set<string>(ROLE_DRAG_COMPATIBLE_TYPES);

/** Returns true when the sidebar item being dragged is an attachable accessory. */
export const isAttachSidebarItem = (item: K8sResourceType | null | undefined): boolean =>
  Boolean(item && ATTACH_DRAG_TYPES.has(item));

/** Returns CSS classes used to highlight compatible/incompatible cards during accessory drags. */
export const getRoleDragClass = (
  isDraggingAttach: boolean,
  nodeType: string | undefined,
  isHovered?: boolean
): string => {
  if (!isDraggingAttach) return '';
  if (nodeType && !ROLE_DRAG_COMPATIBLE_SET.has(nodeType)) return 'role-drag-outside-ns';
  return isHovered ? 'role-drag-inside-ns' : '';
};

/** Returns the green/red card feedback class for the current attachment drag target. */
export const getDropFeedbackClass = (feedback?: 'valid' | 'invalid' | null): string => {
  if (feedback === 'valid') return 'drop-feedback-valid';
  if (feedback === 'invalid') return 'drop-feedback-invalid';
  return '';
};
