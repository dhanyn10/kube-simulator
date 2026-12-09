import { RUNTIMES } from '@/constants/config';

/**
 * Lists the frameworks available for a container runtime.
 *
 * @param runtime - Runtime key such as `'python'` or `'node'`.
 * @returns The configured framework list, or `null` when the runtime is empty,
 * `'none'`, or unknown.
 */
export const getFrameworksForRuntime = (runtime: string): readonly string[] | null => {
  if (!runtime || runtime === 'none') return null;
  const frameworks = RUNTIMES[runtime as keyof typeof RUNTIMES]?.frameworks;
  if (!frameworks) return null;
  return frameworks;
};

/**
 * Resolves Tailwind classes for a framework selector button.
 *
 * @param isActive - Whether the framework is currently selected.
 * @param colorMode - Active UI theme used to pick the idle palette.
 * @returns Class string covering the button background and border.
 */
export const getFrameworkButtonClass = (isActive: boolean, colorMode: string): string => {
  if (isActive) {
    return 'bg-emerald-600 border-emerald-600 text-white';
  }
  if (colorMode === 'dark') {
    return 'bg-slate-950 border-slate-800 hover:border-slate-700';
  }
  return 'bg-white border-slate-200 hover:border-slate-300';
};
