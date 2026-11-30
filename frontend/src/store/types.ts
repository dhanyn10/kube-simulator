import { FlowSlice } from '@/store/slices/createFlowSlice';
import { DeploymentSlice } from '@/store/slices/createDeploymentSlice';
import type { UiSlice } from '@/store/slices/ui/uiSliceTypes';
import { LogSlice } from '@/store/slices/createLogSlice';
import { NodeSlice } from '@/store/slices/createNodeSlice';

/** Severity levels used by flow store log entries. */
export type LogLevel = 'error' | 'warn' | 'fatal' | 'info';
/** Source scope attached to a flow store log entry. */
export type LogScope = 'Simulation' | 'KubeConsole' | 'Store' | 'UI' | 'Backend' | 'System' | (string & {});

/** A single activity log entry stored in the flow state. */
export interface LogEntry {
  id: string;
  level: LogLevel;
  scope?: LogScope;
  message: string;
  timestamp: number;
}

export type { SimulationMetricPoint } from '@/types';

/** State fields shared by every slice of the flow store. */
export interface BaseFlowState {
  clipboard: { nodes: any[]; edges: any[] } | null;
  draggedNodeId: string | null;
  lastActionId: string;
  lastActionName: string;
  currentProject: { id: number; name: string } | null;
  lastSavedSnapshot: string | null;
}

/** Complete composed state of the flow store. */
export interface FlowState
  extends BaseFlowState,
    FlowSlice,
    DeploymentSlice,
    UiSlice,
    LogSlice,
    NodeSlice {}
