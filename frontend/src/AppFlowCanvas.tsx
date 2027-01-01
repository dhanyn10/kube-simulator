import { ReactFlow, Background, Panel } from '@xyflow/react';
import {
  AlignmentGuideOverlay,
  CanvasControlsPanel,
  CanvasMiniMap,
  getFinalCanvasBgColor,
} from '@/features/layout';
import {
  nodeTypes,
  edgeTypes,
  defaultEdgeOptions,
  getCanvasBackgroundVariant,
  getCanvasBackgroundSize,
} from './AppCanvasConfig';
import { useCanvasPodOverlapAutoCorrection } from '@/features/nodes/podSelfLayoutHelpers';

interface AppFlowCanvasProps {
  nodes: any[];
  edges: any[];
  onNodesChange: any;
  onEdgesChange: any;
  onConnect: any;
  onReconnect: any;
  onNodeDragStart: any;
  onNodeDrag: any;
  onNodeDragStop: any;
  onNodeClick: any;
  onEdgeClick: any;
  onPaneClick: any;
  onNodeContextMenu: any;
  onPaneContextMenu: any;
  onDrop: any;
  onDragOver: any;
  onDragLeave: any;
  onNodesDelete: any;
  isModalOverlayActive: boolean;
  colorMode: 'dark' | 'light';
  canvasBgVariant: string;
  canvasBgColor: string;
  canvasBgOpacity: number;
  canvasGridSize: number;
}

export function AppFlowCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onReconnect,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  onNodeClick,
  onEdgeClick,
  onPaneClick,
  onNodeContextMenu,
  onPaneContextMenu,
  onDrop,
  onDragOver,
  onDragLeave,
  onNodesDelete,
  isModalOverlayActive,
  colorMode,
  canvasBgVariant,
  canvasBgColor,
  canvasBgOpacity,
  canvasGridSize,
}: Readonly<AppFlowCanvasProps>) {
  useCanvasPodOverlapAutoCorrection();
  const finalCanvasBgColor = getFinalCanvasBgColor(canvasBgColor, colorMode);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onReconnect={onReconnect}
      onNodeDragStart={onNodeDragStart}
      onNodeDrag={onNodeDrag}
      onNodeDragStop={onNodeDragStop}
      onNodeClick={onNodeClick}
      onEdgeClick={onEdgeClick}
      onPaneClick={onPaneClick}
      onNodeContextMenu={onNodeContextMenu}
      onPaneContextMenu={onPaneContextMenu}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onNodesDelete={onNodesDelete}
      deleteKeyCode={isModalOverlayActive ? null : 'Delete'}
      nodesFocusable={false}
      edgesFocusable={false}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultEdgeOptions={defaultEdgeOptions}
      defaultViewport={{ x: 0, y: 0, zoom: 1.0 }}
      minZoom={0.5}
      maxZoom={1.6}
      className="bg-transparent"
      colorMode={colorMode}
    >
      <Background
        color={finalCanvasBgColor}
        variant={getCanvasBackgroundVariant(canvasBgVariant)}
        gap={canvasGridSize}
        size={getCanvasBackgroundSize(canvasBgVariant)}
        style={{ opacity: canvasBgOpacity }}
      />

      <AlignmentGuideOverlay />
      <CanvasMiniMap />

      <CanvasControlsPanel />

      <Panel position="top-right" className="p-4 flex flex-col gap-3 items-end" />
    </ReactFlow>
  );
}
