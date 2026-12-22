import { useFlowStore } from '@/store';
import { normalizeIngressEnvironment } from '@/lib/utils';
import { resolveIngressLocalAccess } from './localAccess';

export interface IngressNodeProps {
  readonly selectedNode: any;
}

export interface IngressUpdateProps extends IngressNodeProps {
  readonly performUpdate: (updates: any) => void;
}

export interface IngressVisibilityProps extends IngressUpdateProps {
  readonly toggleVisibility: (field: string) => void;
  readonly forceVisible?: boolean;
}

export interface IngressYamlProps extends IngressVisibilityProps {
  readonly toggleYaml: (field: string) => void;
}

export interface IngressTlsSectionProps extends IngressUpdateProps {
  readonly toggleYaml: (field: string) => void;
}

export interface IngressPathSectionProps extends IngressVisibilityProps {
  readonly onOpenPathsSettings?: () => void;
}

/** Full prop set accepted by the compact Ingress settings sidebar. */
export type IngressSectionProps = IngressYamlProps & {
  readonly onOpenPathsSettings?: () => void;
};

export const resolveVisibility = (forceVisible: boolean | undefined, visible: boolean | undefined): boolean =>
  forceVisible === true || visible !== false;

export const resolveVisibilityToggle = (
  forceVisible: boolean | undefined,
  onToggle: () => void
): (() => void) | undefined => (forceVisible ? undefined : onToggle);

export const getButtonStyles = (isSelected: boolean, colorMode: 'dark' | 'light'): string => {
  if (isSelected) return 'bg-rose-500/20 text-rose-400 border-rose-500/40';
  return colorMode === 'dark'
    ? 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200'
    : 'bg-slate-100 text-slate-600 border-slate-200 hover:text-slate-900';
};

export const getDropdownItemStyles = (isSelected: boolean, colorMode: 'dark' | 'light'): string => {
  if (isSelected) {
    return colorMode === 'dark'
      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
      : 'bg-rose-50 text-rose-800 border border-rose-200';
  }
  return colorMode === 'dark'
    ? 'hover:bg-slate-800 hover:text-white'
    : 'hover:bg-slate-100 hover:text-slate-900';
};

export const useIngressState = (selectedNode: any) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const edges = useFlowStore((state) => state.edges) as any[];
  const data = selectedNode.data || {};
  const environment = normalizeIngressEnvironment(data.ingressEnvironment);
  const localAccess = resolveIngressLocalAccess(selectedNode, nodes, edges, environment);
  return { colorMode, nodes, data, environment, isCloud: environment === 'cloud', localAccess };
};
