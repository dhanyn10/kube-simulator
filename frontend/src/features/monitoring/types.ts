import { SimulationMetricPoint } from '@/store/types';
import {
  TimeRangeFilter,
  DeploymentSummary
} from './systemMonitorTypes';

export * from './systemMonitorTypes';

export interface BaseSystemMonitorPanelProps {
  deployments: DeploymentSummary[];
  metrics: Record<string, SimulationMetricPoint[]>;
  colorMode?: 'dark' | 'light';
  interval?: TimeRangeFilter;
  isSimulating?: boolean;
}
