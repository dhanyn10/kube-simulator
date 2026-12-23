import { DetachedLeftSidebar, DetachedRightSidebar } from '@/features/layout';
import { DetachedTerminal } from '@/features/terminal';
import { DetachedMonitoring } from '@/features/monitoring';
import { DetachedTrafficProfile } from '@/features/config';

interface AppDetachedViewProps {
  mode: string | null;
  syncActions: any;
}

export function AppDetachedView({ mode, syncActions }: Readonly<AppDetachedViewProps>) {
  if (mode === 'monitoring') {
    return <DetachedMonitoring />;
  }

  if (mode === 'sidebar-left') {
    return <DetachedLeftSidebar />;
  }

  if (mode === 'sidebar-right') {
    return <DetachedRightSidebar />;
  }

  if (mode === 'terminal') {
    return <DetachedTerminal syncActions={syncActions} />;
  }

  if (mode === 'traffic-profile') {
    return <DetachedTrafficProfile />;
  }

  return null;
}
