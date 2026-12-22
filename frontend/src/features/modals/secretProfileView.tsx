import React from 'react';
import { ArrowLeft } from 'lucide-react';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { ResourcePrecedenceView } from './ResourcePrecedenceView';

export interface SecretProfileViewProps {
  readonly selectedProfile: string | null;
  readonly profileItems: OverviewItem[];
  readonly isDark: boolean;
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
  readonly onBack: () => void;
}

export const SecretProfileView: React.FC<SecretProfileViewProps> = ({
  selectedProfile,
  profileItems,
  isDark,
  onEditItem,
  onDeleteItem,
  onBack,
}) => (
  <div className="space-y-4">
    <div className="section-header-bordered">
      <button
        type="button"
        data-testid="secret-profile-back-button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft size={13} />
        <span>Back to Secret list</span>
      </button>
      <span className="mono-muted">
        Profile: <strong className="text-rose-400">{selectedProfile}</strong>
      </span>
    </div>

    <ResourcePrecedenceView
      resourceType="Secret"
      accentColor="rose"
      profileName={selectedProfile!}
      items={profileItems}
      isDark={isDark}
      onEditItem={onEditItem}
      onDeleteItem={onDeleteItem}
    />
  </div>
);
