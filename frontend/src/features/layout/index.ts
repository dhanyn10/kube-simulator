/**
 * Layout feature — public API.
 *
 * Shell chrome (menubar peers, sidebars, backstage), simulation/window controls
 * and the hooks + helpers that drive them.
 */


export { getFinalCanvasBgColor } from './canvasBgHelpers';
export { isAnyModalOverlayOpen } from './useModalOverlayState';
export { AlignmentGuideOverlay } from './AlignmentGuideOverlay';
export { CanvasControlsPanel } from './CanvasControlsPanel';
export { CanvasMiniMap } from './CanvasMiniMap';
export { DetachedLeftSidebar } from './DetachedLeftSidebar';
export { DetachedRightSidebar } from './DetachedRightSidebar';
export { FileBackstageView } from './FileBackstageView';
export { RightSidebar } from './RightSidebar';
export { Sidebar } from './Sidebar';
export { SaveModal } from './SaveModal';
