import type { LucideIcon } from 'lucide-react';
import type { OverviewItem } from './attachedResourceOverviewHelpers';

export type ProfileColorMode = 'dark' | 'light';
export type ProfileAccent = 'purple' | 'fuchsia' | 'emerald';


/** One resource-specific table column rendered after the shared location columns. */
export interface ProfileDetailColumn {
  readonly key: string;
  readonly label: string;
  readonly render: (row: OverviewItem) => React.ReactNode;
}

export interface RecordedProfileListProps {
  readonly colorMode: ProfileColorMode;
  readonly rows: OverviewItem[];
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly activeProfileId?: string;
  readonly accent: ProfileAccent;
  readonly icon: LucideIcon;
  readonly emptyText: string;
  readonly detailColumns: ProfileDetailColumn[];
  readonly onReuse: (row: OverviewItem) => void;
  readonly onEdit: (row: OverviewItem) => void;
  readonly onDuplicate: (row: OverviewItem) => void;
  readonly onDelete: (row: OverviewItem) => void;
}

export const ACCENTS: Record<ProfileAccent, {
  name: string;
  badge: string;
  actionHover: string;
  activeRowDark: string;
  activeRowLight: string;
  focusBorder: string;
}> = {
  purple: {
    name: 'text-purple-400',
    badge: 'border-purple-500/30 text-purple-300',
    actionHover: 'hover:text-purple-300 hover:bg-purple-500/10',
    activeRowDark: 'bg-purple-500/5',
    activeRowLight: 'bg-purple-50/60',
    focusBorder: 'focus:border-purple-500',
  },
  fuchsia: {
    name: 'text-fuchsia-400',
    badge: 'border-fuchsia-500/30 text-fuchsia-300',
    actionHover: 'hover:text-fuchsia-300 hover:bg-fuchsia-500/10',
    activeRowDark: 'bg-fuchsia-500/5',
    activeRowLight: 'bg-fuchsia-50/60',
    focusBorder: 'focus:border-fuchsia-500',
  },
  emerald: {
    name: 'text-emerald-400',
    badge: 'border-emerald-500/30 text-emerald-300',
    actionHover: 'hover:text-emerald-300 hover:bg-emerald-500/10',
    activeRowDark: 'bg-emerald-500/5',
    activeRowLight: 'bg-emerald-50/60',
    focusBorder: 'focus:border-emerald-500',
  },
};

export const matchesSearch = (row: OverviewItem, term: string): boolean =>
  row.name.toLowerCase().includes(term) ||
  (row.profileName ?? '').toLowerCase().includes(term) ||
  row.ownerNode.label.toLowerCase().includes(term) ||
  row.ownerNode.type.toLowerCase().includes(term);
