import { useFlowStore } from '@/store';
import { TerminalPanelContent, type TerminalPanelProps } from './TerminalPanelContent';

export type { TerminalPanelProps } from './TerminalPanelContent';

export const TerminalPanel = (props: TerminalPanelProps) => {
  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  if (!props.isDetached && !isTerminalOpen) return null;
  return <TerminalPanelContent {...props} />;
};
