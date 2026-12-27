import {
  ProjectItem,
  AutosaveItem,
  HistoryItem,
  InternetProfileItem,
  LogFields,
} from './IBackendGateway';

import type { CombinedProfile, TrafficWeightProfile } from '@/types';

export interface MockGatewayContext {
  readonly projects: Map<number, ProjectItem>;
  readonly settings: Map<string, string>;
  autosaves: AutosaveItem[];
  readonly internetProfiles: Map<string, InternetProfileItem>;
  readonly trafficWeightProfiles: Map<string, TrafficWeightProfile>;
  readonly combinedProfiles: Map<string, CombinedProfile>;
  readonly historyLogs: HistoryItem[];
  readonly historySnapshots: string[];
  currentHistoryIndex: number;
  readonly loggedMessages: Array<{ category: string; level: string; message: string; fields?: LogFields }>;
  windowState: 'normal' | 'minimized' | 'maximized' | 'closed';
  initialFile: string;
  emitEvent(eventName: string, ...args: any[]): void;
}
