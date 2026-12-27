/**
 * Calculates card container background styling classes based on profile application status and color mode.
 */
export const getProfileCardBgClass = (isApplied: boolean, colorMode: string): string => {
  if (isApplied) {
    return colorMode === 'dark'
      ? 'bg-slate-900 border-blue-500 shadow-md shadow-blue-500/20 ring-1 ring-blue-500'
      : 'bg-blue-50/70 border-blue-500 shadow-md ring-1 ring-blue-500';
  }
  return colorMode === 'dark'
    ? 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900/50'
    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50';
};

/**
 * Calculates Apply button styling classes based on profile application status and color mode.
 */
export const getApplyButtonClass = (isApplied: boolean, colorMode: string): string => {
  if (isApplied) {
    return 'border-blue-500 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20';
  }
  return colorMode === 'dark'
    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
    : 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700';
};

/**
 * Calculates Auto Save button styling classes based on save status and color mode.
 */
export const getAutoSaveButtonClass = (
  status: 'idle' | 'saving' | 'saved' | 'error',
  colorMode: string
): string => {
  if (status === 'saving') {
    return 'border-blue-500/50 bg-blue-500/10 text-blue-400';
  }
  if (status === 'saved') {
    return 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400';
  }
  if (status === 'error') {
    return 'border-rose-500/60 bg-rose-500/10 text-rose-400';
  }
  if (colorMode === 'dark') {
    return 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200';
  }
  return 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700';
};
