import dagre from 'dagre';
import { Edge, Node } from '@xyflow/react';
import { getNodeSize } from '@/lib/layoutGeometry';

export type AutoLayoutDirection = 'LR' | 'TB';

interface LayoutPoint {
  x: number;
  y: number;
}

interface LayoutMember {
  node: Node;
  offset: LayoutPoint;
}

interface LayoutEntity {
  id: string;
  width: number;
  height: number;
  members: LayoutMember[];
}

const getNodeGroupId = (node: Node): string | null => {
  const data = node.data as Record<string, unknown> | undefined;
  const groupId = data?.groupId;
  if (typeof groupId !== 'string' || groupId.trim() === '') return null;
  return groupId;
};

const getEntityIdForTopLevelNode = (node: Node): string => {
  const groupId = getNodeGroupId(node);
  return groupId ? `group:${groupId}` : node.id;
};

const buildLayoutEntities = (topLevelNodes: Node[]): LayoutEntity[] => {
  const membersByEntity = new Map<string, Node[]>();
  topLevelNodes.forEach((node) => {
    const entityId = getEntityIdForTopLevelNode(node);
    const existing = membersByEntity.get(entityId) ?? [];
    existing.push(node);
    membersByEntity.set(entityId, existing);
  });

  const entities: LayoutEntity[] = [];
  membersByEntity.forEach((memberNodes, entityId) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    memberNodes.forEach((node) => {
      const size = getNodeSize(node);
      const x = node.position?.x ?? 0;
      const y = node.position?.y ?? 0;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + size.width > maxX) maxX = x + size.width;
      if (y + size.height > maxY) maxY = y + size.height;
    });

    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const members = memberNodes.map((node) => ({
      node,
      offset: {
        x: (node.position?.x ?? 0) - minX,
        y: (node.position?.y ?? 0) - minY,
      },
    }));

    entities.push({ id: entityId, width, height, members });
  });

  return entities;
};

const resolveTopLevelNode = (
  nodeId: string,
  nodeMap: Map<string, Node>
): Node | undefined => {
  let current = nodeMap.get(nodeId);
  const visited = new Set<string>();
  while (current?.parentId && !visited.has(current.id)) {
    visited.add(current.id);
    current = nodeMap.get(current.parentId);
  }
  return current;
};

const buildAnchorByNodeId = (
  nodes: Node[],
  nodeMap: Map<string, Node>,
  entityIds: Set<string>
): Map<string, string> => {
  const anchors = new Map<string, string>();
  nodes.forEach((node) => {
    if (!node.id) return;
    const topLevel = resolveTopLevelNode(node.id, nodeMap);
    if (!topLevel?.id) return;
    const entityId = getEntityIdForTopLevelNode(topLevel);
    if (entityIds.has(entityId)) {
      anchors.set(node.id, entityId);
    }
  });
  return anchors;
};

const buildNormalizedEdges = (
  edges: Edge[],
  anchorByNodeId: Map<string, string>
): Array<{ source: string; target: string }> => {
  const normalized: Array<{ source: string; target: string }> = [];
  const seen = new Set<string>();

  edges.forEach((edge) => {
    const source = anchorByNodeId.get(edge.source);
    const target = anchorByNodeId.get(edge.target);
    if (!source || !target || source === target) return;

    const key = `${source}->${target}`;
    if (seen.has(key)) return;
    seen.add(key);
    normalized.push({ source, target });
  });

  return normalized;
};

const computeEntityPositions = (entities: LayoutEntity[], graph: dagre.graphlib.Graph): Map<string, LayoutPoint> => {
  const positions = new Map<string, LayoutPoint>();
  entities.forEach((entity) => {
    const positionedNode = graph.node(entity.id);
    if (!positionedNode || !Number.isFinite(positionedNode.x) || !Number.isFinite(positionedNode.y)) {
      return;
    }

    const topLeftX = positionedNode.x - entity.width / 2;
    const topLeftY = positionedNode.y - entity.height / 2;
    entity.members.forEach((member) => {
      if (!member.node.id) return;
      positions.set(member.node.id, {
        x: topLeftX + member.offset.x,
        y: topLeftY + member.offset.y,
      });
    });
  });
  return positions;
};

/**
 * Computes automatic graph layout for top-level nodes using dagre.
 * Child nodes (`parentId`) stay in place, grouped nodes keep their relative offsets,
 * and edges touching child nodes are normalized to their top-level anchor.
 */
export const computeAutoLayout = (
  nodes: Node[],
  edges: Edge[],
  direction: AutoLayoutDirection
): Node[] => {
  const nodeMap = new Map<string, Node>();
  nodes.forEach((node) => {
    if (node.id) nodeMap.set(node.id, node);
  });

  const topLevelNodes = nodes.filter((node) => !node.parentId && node.id);
  if (topLevelNodes.length === 0) return nodes;

  const entities = buildLayoutEntities(topLevelNodes);
  const entityIds = new Set(entities.map((entity) => entity.id));
  const anchorByNodeId = buildAnchorByNodeId(nodes, nodeMap, entityIds);

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, nodesep: 100, ranksep: 200 });
  entities.forEach((entity) => {
    graph.setNode(entity.id, { width: entity.width, height: entity.height });
  });
  buildNormalizedEdges(edges, anchorByNodeId).forEach(({ source, target }) => {
    graph.setEdge(source, target);
  });

  dagre.layout(graph);
  const positionsByNodeId = computeEntityPositions(entities, graph);

  return nodes.map((node) => {
    if (!node.id || node.parentId) return node;
    const position = positionsByNodeId.get(node.id);
    if (!position) return node;
    return { ...node, position };
  });
};
