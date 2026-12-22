import type { MockGatewayContext } from './mockGatewayContext';

async function minimizeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'minimized';
}

async function maximizeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'maximized';
}

async function closeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'closed';
}

async function calculateAppHeight(_ctx: MockGatewayContext, screenHeight: number): Promise<number> {
  return Math.round(screenHeight * 0.85);
}

async function getTargetScreen(_ctx: MockGatewayContext, _screens: any[]): Promise<any> {
  return false;
}

async function getTargetScreenHeight(
  _ctx: MockGatewayContext,
  _screens: any[]
): Promise<number | boolean> {
  return 1080;
}

async function openSimulationWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return true;
}

function openDevTools(_ctx: MockGatewayContext): Promise<void> {
  return Promise.resolve();
}

async function closeSimulationWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return true;
}

async function openSidebarWindow(_ctx: MockGatewayContext, _side: 'left' | 'right'): Promise<boolean> {
  return true;
}

async function closeSidebarWindow(_ctx: MockGatewayContext, _side: 'left' | 'right'): Promise<boolean> {
  return true;
}

async function openTerminalWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return true;
}

async function closeTerminalWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return true;
}

export const mockWindowOps = {
  minimizeWindow,
  maximizeWindow,
  closeWindow,
  calculateAppHeight,
  getTargetScreen,
  getTargetScreenHeight,
  openSimulationWindow,
  openDevTools,
  closeSimulationWindow,
  openSidebarWindow,
  closeSidebarWindow,
  openTerminalWindow,
  closeTerminalWindow,
};
