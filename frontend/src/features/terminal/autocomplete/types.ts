import type { Node } from '@xyflow/react';

export interface SuggestionItem {
  value: string;
  label: string;
  category: 'Command' | 'Subcommand' | 'Pod' | 'Deployment' | 'Service' | 'Utility' | 'Admin';
  description?: string;
  subItems?: string[];
  disabled?: boolean;
  disabledReason?: string;
}

export interface CommandSpecNode {
  name: string;
  category?: SuggestionItem['category'];
  description?: string;
  requiresResourceReason?: (nodes: Node[]) => string | null;
  children?: CommandSpecNode[];
  dynamicChildren?: (nodes: Node[]) => CommandSpecNode[];
  subItemsResolver?: (nodes: Node[]) => string[];
}
