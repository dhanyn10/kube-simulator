export type CanvasControlId =
  | 'zoom-in'
  | 'zoom-out'
  | 'fit-view'
  | 'auto-arrange'
  | 'focus-selection'
  | 'reset-view'
  | 'autofocus';

export interface CanvasControlDefinition {
  id: CanvasControlId;
  title: string;
  testId: string;
  defaultVisible: boolean;
}

export const CANVAS_CONTROL_DEFINITIONS: readonly CanvasControlDefinition[] = [
  { id: 'zoom-in', title: 'Zoom In', testId: 'zoom-in-btn', defaultVisible: true },
  { id: 'zoom-out', title: 'Zoom Out', testId: 'zoom-out-btn', defaultVisible: true },
  { id: 'fit-view', title: 'Fit View', testId: 'fit-view-btn', defaultVisible: true },
  { id: 'auto-arrange', title: 'Auto Arrange', testId: 'auto-layout-btn', defaultVisible: false },
  { id: 'focus-selection', title: 'Focus Selection', testId: 'focus-selection-btn', defaultVisible: false },
  { id: 'reset-view', title: 'Reset View', testId: 'reset-view-btn', defaultVisible: false },
  { id: 'autofocus', title: 'Autofocus', testId: 'autofocus-btn', defaultVisible: true },
];

export const DEFAULT_CANVAS_CONTROL_VISIBILITY: Record<CanvasControlId, boolean> = {
  'zoom-in': true,
  'zoom-out': true,
  'fit-view': true,
  'auto-arrange': false,
  'focus-selection': false,
  'reset-view': false,
  autofocus: true,
};

export const isCanvasControlId = (value: string): value is CanvasControlId =>
  CANVAS_CONTROL_DEFINITIONS.some((definition) => definition.id === value);

/** Normalizes persisted canvas control visibility, falling back to defaults per control. */
export const normalizeCanvasControlVisibility = (
  value: unknown
): Record<CanvasControlId, boolean> => {
  const result = { ...DEFAULT_CANVAS_CONTROL_VISIBILITY };
  if (!value || typeof value !== 'object') return result;

  const record = value as Record<string, unknown>;
  CANVAS_CONTROL_DEFINITIONS.forEach((definition) => {
    const rawValue = record[definition.id];
    if (typeof rawValue === 'boolean') {
      result[definition.id] = rawValue;
    }
  });
  return result;
};
