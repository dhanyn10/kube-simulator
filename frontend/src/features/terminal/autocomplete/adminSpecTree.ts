import { APP_VERSION, getNextMinorVersion } from '@/constants/config';
import type { CommandSpecNode } from './types';

const NEXT_MINOR_VERSION = getNextMinorVersion(APP_VERSION);

export const ADMIN_SPEC_TREE: CommandSpecNode[] = [
  {
    name: 'try',
    category: 'Admin',
    description: 'Admin Simulation Commands',
    children: [
      {
        name: 'version',
        category: 'Admin',
        description: 'Simulate application versions',
        children: [
          { name: `update ${NEXT_MINOR_VERSION}`, category: 'Admin', description: 'Simulate update notification badge button' },
          { name: `current ${APP_VERSION}`, category: 'Admin', description: 'Simulate current application version' },
          { name: 'clear', category: 'Admin', description: 'Clear simulated current version' },
        ],
      },
      { name: 'clear', category: 'Admin', description: 'Clear all simulated version settings' },
      { name: 'status', category: 'Admin', description: 'View secret mode status' },
    ],
  },
  { name: 'logout', category: 'Admin', description: 'Exit Admin Mode and return to standard CLI' },
];
