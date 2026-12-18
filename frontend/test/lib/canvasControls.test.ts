import { describe, it, expect } from 'vitest';
import {
  CANVAS_CONTROL_DEFINITIONS,
  DEFAULT_CANVAS_CONTROL_VISIBILITY,
  isCanvasControlId,
  normalizeCanvasControlVisibility,
} from '@/lib/canvasControls';

describe('canvasControls', () => {
  it('defines all default controls as visible', () => {
    expect(CANVAS_CONTROL_DEFINITIONS.length).toBeGreaterThan(0);
    CANVAS_CONTROL_DEFINITIONS.forEach((definition) => {
      expect(DEFAULT_CANVAS_CONTROL_VISIBILITY[definition.id]).toBe(true);
      expect(isCanvasControlId(definition.id)).toBe(true);
    });
    expect(isCanvasControlId('unknown-control')).toBe(false);
  });

  it('normalizes persisted visibility with defaults for missing or invalid controls', () => {
    expect(normalizeCanvasControlVisibility(null)).toEqual(DEFAULT_CANVAS_CONTROL_VISIBILITY);
    expect(normalizeCanvasControlVisibility('invalid')).toEqual(DEFAULT_CANVAS_CONTROL_VISIBILITY);

    const normalized = normalizeCanvasControlVisibility({
      'zoom-in': false,
      autofocus: false,
      'fit-view': 'not-bool',
      'unknown-control': false,
    });

    expect(normalized['zoom-in']).toBe(false);
    expect(normalized.autofocus).toBe(false);
    expect(normalized['fit-view']).toBe(true);
    expect(normalized['reset-view']).toBe(true);
  });
});
