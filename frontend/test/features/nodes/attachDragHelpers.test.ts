import { describe, expect, it } from 'vitest';
import {
  ATTACH_DRAG_TYPES,
  ROLE_DRAG_COMPATIBLE_TYPES,
  getDropFeedbackClass,
  getRoleDragClass,
  isAttachSidebarItem,
} from '@/features/nodes/attachDragHelpers';

describe('attachDragHelpers', () => {
  it('detects attachable sidebar drag items', () => {
    for (const type of ATTACH_DRAG_TYPES) {
      expect(isAttachSidebarItem(type)).toBe(true);
    }
    expect(isAttachSidebarItem('Deployment')).toBe(false);
    expect(isAttachSidebarItem(null)).toBe(false);
    expect(isAttachSidebarItem(undefined)).toBe(false);
  });

  it('returns highlight classes for compatible and incompatible drop targets', () => {
    expect(getRoleDragClass(false, 'Pod', true)).toBe('');
    expect(ROLE_DRAG_COMPATIBLE_TYPES).toContain('StatefulSet');
    expect(getRoleDragClass(true, 'Pod', true)).toBe('role-drag-inside-ns');
    expect(getRoleDragClass(true, 'StatefulSet', true)).toBe('role-drag-inside-ns');
    expect(getRoleDragClass(true, 'Pod', false)).toBe('');
    expect(getRoleDragClass(true, 'Internet', true)).toBe('role-drag-outside-ns');
    expect(getRoleDragClass(true, undefined, false)).toBe('');
  });

  it('maps drop feedback to green/red CSS classes', () => {
    expect(getDropFeedbackClass('valid')).toBe('drop-feedback-valid');
    expect(getDropFeedbackClass('invalid')).toBe('drop-feedback-invalid');
    expect(getDropFeedbackClass(undefined)).toBe('');
    expect(getDropFeedbackClass(null)).toBe('');
  });
});
