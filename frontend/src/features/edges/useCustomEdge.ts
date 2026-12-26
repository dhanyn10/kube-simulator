import { useReactFlow, getBezierPath } from '@xyflow/react';
import { useFlowStore } from '@/store';
import {
  checkDownstreamErrorState,
  findDownstreamUnreadyNode,
  getTargetLoggableNode,
} from './edgeHelpers';

/**
 * Custom hook encapsulating state and business logic for CustomEdge.
 */
export const useCustomEdge = (props: {
  id: string;
  source: string;
  target: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: any;
  targetPosition: any;
  data?: any;
}) => {
  const { setEdges } = useReactFlow();
  const toggleEdgeSettings = useFlowStore((state: any) => state.toggleEdgeSettings);
  const setConfiguringEdgeId = useFlowStore((state: any) => state.setConfiguringEdgeId);
  const configuringEdgeId = useFlowStore((state: any) => state.configuringEdgeId);
  const activeSimulationEdges = useFlowStore((state: any) => state.activeSimulationEdges);
  const nodes = useFlowStore((state: any) => state.nodes);
  const edges = useFlowStore((state: any) => state.edges);
  const globalEdgeColor = useFlowStore((state: any) => state.globalEdgeColor);
  const globalEdgeErrorColor = useFlowStore((state: any) => state.globalEdgeErrorColor);
  const colorMode = useFlowStore((state: any) => state.colorMode);
  const setTerminalOpen = useFlowStore((state: any) => state.setTerminalOpen);
  const setTerminalActiveTab = useFlowStore((state: any) => state.setTerminalActiveTab);
  const setTerminalSelectedResourceId = useFlowStore((state: any) => state.setTerminalSelectedResourceId);
  const addActivityLog = useFlowStore((state: any) => state.addActivityLog);

  const isConfiguring = String(configuringEdgeId) === String(props.id);
  const isSimulating = activeSimulationEdges.some((eid: any) => String(eid) === String(props.id));
  const isDark = colorMode === 'dark';
  const validationError = props.data?.validationError;

  const isTargetError = checkDownstreamErrorState(
    isSimulating,
    validationError,
    props.target,
    nodes,
    edges,
    activeSimulationEdges
  );

  const getStrokeColor = () => {
    if (validationError || isTargetError) return globalEdgeErrorColor;
    return globalEdgeColor;
  };

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
  });

  const edgeWidth = props.data?.width || 2;

  const onRemove = (event: React.MouseEvent) => {
    event.stopPropagation();
    setEdges((prev) => prev.filter((edge) => edge.id !== props.id));
    if (isConfiguring) setConfiguringEdgeId(null);
  };

  const onSettings = (event: React.MouseEvent) => {
    event.stopPropagation();
    toggleEdgeSettings(props.id);
  };

  const hasAlert = Boolean(validationError || isTargetError);
  const alertTooltip = validationError || 'Downstream target error / workload not ready';

  const onAlertClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    setTerminalOpen(true);

    const loggableNode = getTargetLoggableNode(props.target, isTargetError, nodes, edges, activeSimulationEdges);

    if (loggableNode) {
      setTerminalSelectedResourceId(loggableNode.id);
      setTerminalActiveTab('logs');
    } else {
      setTerminalActiveTab('activity');
    }

    const targetNode = nodes.find((n: any) => String(n.id) === props.target);
    const sourceNode = nodes.find((n: any) => String(n.id) === props.source);
    const sLabel = sourceNode?.data?.label || props.source;
    const tLabel = targetNode?.data?.label || props.target;

    if (validationError) {
      addActivityLog(`[Connection Alert] ${sLabel} -> ${tLabel}: ${validationError}`);
    } else if (isTargetError) {
      const unreadyNode = findDownstreamUnreadyNode(props.target, nodes, edges, activeSimulationEdges);
      const uLabel = unreadyNode?.data?.label || unreadyNode?.id || props.target;
      addActivityLog(`[Connection Alert] Downstream workload ${unreadyNode?.type?.toLowerCase() || 'resource'}/${uLabel} is not in ready state.`);
    }
  };

  return {
    isConfiguring,
    isSimulating,
    isDark,
    colorMode,
    validationError,
    isTargetError,
    getStrokeColor,
    edgePath,
    labelX,
    labelY,
    edgeWidth,
    hasAlert,
    alertTooltip,
    onRemove,
    onSettings,
    onAlertClick,
  };
};
