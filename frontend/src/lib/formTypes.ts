/**
 * Dependency-free form model types shared by feature hooks (`activities/`) and UI
 * components (`components/`). Keeping them here prevents `activities -> components`
 * imports purely for type references.
 */

export interface KeyValueItem {
  id: string;
  key: string;
  value: string;
}

export interface ComponentOption {
  readonly id: string;
  readonly label: string;
  readonly type: string;
}

export type FilterLevel = 'all' | 'error' | 'warn' | 'info';
