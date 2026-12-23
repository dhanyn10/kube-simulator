import type { MockGatewayContext } from './mockGatewayContext';

function minimizeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'minimized';
  return Promise.resolve();
}

function maximizeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'maximized';
  return Promise.resolve();
}

function closeWindow(ctx: MockGatewayContext): Promise<void> {
  ctx.windowState = 'closed';
  return Promise.resolve();
}

function calculateAppHeight(_ctx: MockGatewayContext, screenHeight: number): Promise<number> {
  return Promise.resolve(Math.round(screenHeight * 0.85));
}

function getTargetScreen(_ctx: MockGatewayContext, _screens: any[]): Promise<any> {
  return Promise.resolve(false);
}

function getTargetScreenHeight(
  _ctx: MockGatewayContext,
  _screens: any[]
): Promise<number | boolean> {
  return Promise.resolve(1080);
}

function openSimulationWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return Promise.resolve(true);
}

function openDevTools(_ctx: MockGatewayContext): Promise<void> {
  return Promise.resolve();
}

function closeSimulationWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return Promise.resolve(true);
}

function openSidebarWindow(_ctx: MockGatewayContext, _side: 'left' | 'right'): Promise<boolean> {
  return Promise.resolve(true);
}

function closeSidebarWindow(_ctx: MockGatewayContext, _side: 'left' | 'right'): Promise<boolean> {
  return Promise.resolve(true);
}

function openTerminalWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return Promise.resolve(true);
}

function closeTerminalWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return Promise.resolve(true);
}

function openTrafficProfileWindow(_ctx: MockGatewayContext): Promise<boolean> {
  return Promise.resolve(true);
}

function closeTrafficProfileWindow(ctx: MockGatewayContext): Promise<boolean> {
  ctx.emitEvent('traffic-profile-detached-closed');
  return Promise.resolve(true);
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
  openTrafficProfileWindow,
  closeTrafficProfileWindow,
};
