import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import {
  K8sConfigMapItem,
  K8sHpaItem,
  K8sResourceLimitItem,
  K8sResourceType,
  K8sRoleItem,
  K8sSecretItem,
  K8sVpaItem,
} from '@/types';
import { extractAllOverviewItems } from './attachedResourceOverviewHelpers';

type ProfileModalMode = 'form' | 'list';
export type ProfileColorMode = 'dark' | 'light';
type ProfileAccent = 'fuchsia' | 'emerald' | 'purple';

/** Any saved library item that can be rendered by the recorded-profile list. */
type ProfileSavedResource =
  | K8sHpaItem
  | K8sVpaItem
  | K8sConfigMapItem
  | K8sSecretItem
  | K8sRoleItem
  | K8sResourceLimitItem;

/** Accent classes shared by the profile modal footer buttons. */
const PROFILE_ACCENT_BUTTON: Record<ProfileAccent, string> = {
  fuchsia: 'bg-fuchsia-600 hover:bg-fuchsia-500',
  emerald: 'bg-emerald-600 hover:bg-emerald-500',
  purple: 'bg-purple-600 hover:bg-purple-500',
};

/** Shared text input styling used by profile forms. */
export const profileFormInputClass = (colorMode: ProfileColorMode, focusRingClass: string): string =>
  classNames(
    'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none transition-all',
    focusRingClass,
    colorMode === 'dark'
      ? 'bg-slate-950 border-slate-800 text-slate-100'
      : 'bg-slate-50 border-slate-300 text-slate-900'
  );

const profileCancelClass = (colorMode: ProfileColorMode): string =>
  classNames(
    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
    colorMode === 'dark'
      ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
  );

interface ProfileFormBackButtonProps {
  readonly noun: string;
  readonly accentTextClass: string;
  readonly testId: string;
  readonly onBack: () => void;
}

/** "Back to <noun> list" affordance shown at the top of a profile form. */
export const ProfileFormBackButton: React.FC<ProfileFormBackButtonProps> = ({
  noun,
  accentTextClass,
  testId,
  onBack,
}) => (
  <div className="section-header-bordered">
    <button
      type="button"
      data-testid={testId}
      onClick={onBack}
      className={classNames('flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer', accentTextClass)}
    >
      <ArrowLeft size={13} />
      <span>Back to {noun} list</span>
    </button>
  </div>
);

interface ProfileModalFooterProps {
  readonly mode: ProfileModalMode;
  readonly colorMode: ProfileColorMode;
  readonly hasExistingProfile: boolean;
  readonly noun: string;
  readonly accent: ProfileAccent;
  readonly onNew: () => void;
  readonly onClose: () => void;
  readonly onSave: () => void;
  readonly canCreate?: boolean;
}

/** Shared footer for the HPA/VPA profile modals (list vs form modes). */
export const ProfileModalFooter: React.FC<ProfileModalFooterProps> = ({
  mode,
  colorMode,
  hasExistingProfile,
  noun,
  accent,
  onNew,
  onClose,
  onSave,
  canCreate = true,
}) => {
  const cancelClass = profileCancelClass(colorMode);
  const accentClass = PROFILE_ACCENT_BUTTON[accent];

  if (mode === 'list') {
    return (
      <div className={classNames('flex items-center w-full', canCreate ? 'justify-between' : 'justify-end')}>
        {canCreate && (
          <button
            type="button"
            onClick={onNew}
            className={classNames('px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-md transition-all cursor-pointer', accentClass)}
          >
            + New {noun}
          </button>
        )}
        <button type="button" onClick={onClose} className={cancelClass}>
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button type="button" onClick={onClose} className={cancelClass}>
        Cancel
      </button>
      <button
        type="button"
        onClick={onSave}
        className={classNames('px-4 py-1.5 rounded-lg text-xs font-semibold text-white shadow-md transition-all cursor-pointer', accentClass)}
      >
        {hasExistingProfile ? `Update ${noun}` : `Attach ${noun}`}
      </button>
    </div>
  );
};

interface UseRecordedProfileModalParams<T extends ProfileSavedResource> {
  readonly isOpen: boolean;
  readonly initialItem: T | null | undefined;
  readonly initialViewMode?: ProfileModalMode;
  readonly resourceType: K8sResourceType;
  readonly savedResources: T[];
  readonly loadItem: (item: T | null) => void;
}

/**
 * Shared list/form state for the recorded-profile modals: tabs, search, and the
 * overview rows extracted from canvas nodes plus the saved library.
 */
export function useRecordedProfileModal<T extends ProfileSavedResource>({
  isOpen,
  initialItem,
  initialViewMode = 'form',
  resourceType,
  savedResources,
  loadItem,
}: UseRecordedProfileModalParams<T>) {
  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const [mode, setMode] = useState<ProfileModalMode>('form');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setMode(initialItem ? 'form' : initialViewMode);
  }, [isOpen, initialItem, initialViewMode]);

  const currentProfileName = getActiveProfileName(currentProject);
  const overviewItems = useMemo(
    () => extractAllOverviewItems(nodes, resourceType, savedResources, currentProfileName),
    [nodes, resourceType, savedResources, currentProfileName]
  );

  const handleNew = () => {
    loadItem(null);
    setMode('form');
  };
  const handleSelect = (item: T) => {
    loadItem(item);
    setMode('form');
  };

  return {
    mode,
    setMode,
    search,
    setSearch,
    overviewItems,
    handleNew,
    handleSelect,
  };
}
