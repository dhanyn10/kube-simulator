/**
 * Maps raw backend project node objects into React Flow node structures with stringified IDs.
 *
 * @param nodes Raw node array from saved project payload
 * @returns Array of mapped node objects with stringified ID references
 */
export const mapProjectNodes = (nodes: any[]): any[] => {
  return (nodes || []).map((node: any) => ({
    ...node,
    id: String(node.id),
    parentId: node.parentId ? String(node.parentId) : undefined
  }));
};

/**
 * Maps raw backend project edge objects into custom React Flow edges with stringified IDs.
 *
 * @param edges Raw edge array from saved project payload
 * @returns Array of mapped edge objects with 'custom' edge rendering type
 */
export const mapProjectEdges = (edges: any[]): any[] => {
  return (edges || []).map((edge: any) => ({
    ...edge,
    id: String(edge.id),
    source: String(edge.source),
    target: String(edge.target),
    type: 'custom'
  }));
};

/**
 * Generates a default timestamped architecture project name in 'Project-DDMMYYYYHHMMSS' format.
 *
 * @returns Formatted timestamped default project name string
 */
export const generateTimestampedProjectName = (): string => {
  const now = new Date();
  const pad = (value: number) => value.toString().padStart(2, '0');
  const dmyhis = `${pad(now.getDate())}${pad(now.getMonth() + 1)}${now.getFullYear()}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `Project-${dmyhis}`;
};
