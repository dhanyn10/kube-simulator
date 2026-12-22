import { describe, it, expect } from 'vitest';
import {
  CANVAS_CONTROL_DEFINITIONS,
  DEFAULT_CANVAS_CONTROL_VISIBILITY,
  isCanvasControlId,
  normalizeCanvasControlVisibility,
} from '@/features/ui/canvasControls';

describe('canvasControls', () => {
  it('defines default controls matching the default visibility map', () => {
    expect(CANVAS_CONTROL_DEFINITIONS.length).toBeGreaterThan(0);
    CANVAS_CONTROL_DEFINITIONS.forEach((definition) => {
      expect(DEFAULT_CANVAS_CONTROL_VISIBILITY[definition.id]).toBe(definition.defaultVisible);
      expect(isCanvasControlId(definition.id)).toBe(true);
    });
    expect(isCanvasControlId('unknown-control')).toBe(false);
    expect(DEFAULT_CANVAS_CONTROL_VISIBILITY).toEqual({
      'zoom-in': true,
      'zoom-out': true,
      'fit-view': true,
      'auto-arrange': false,
      'focus-selection': false,
      'reset-view': false,
      autofocus: true,
    });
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
    expect(normalized['reset-view']).toBe(false);
  });
});
