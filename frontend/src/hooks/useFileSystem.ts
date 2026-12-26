import { generateCanvasYaml } from '@/features/manifest';
import { logger } from '@/features/logging/logger';
import React, { useCallback } from 'react';
import { useFlowStore } from '@/store';
import { hydrateNodes } from '@/store/nodeHelpers';
import { Node, Edge } from '@xyflow/react';
import { getBackendGateway } from '@/gateway';
import { registerEmbeddedResourceLimitItems } from '@/features/workload/resourceLimitItemActions';
import { registerEmbeddedHpaItems } from '@/features/workload/hpaItemActions';

interface CanvasPayload {
  nodes?: any[];
  edges?: any[];
  [key: string]: any;
}

export const CURRENT_INFRA_SCHEMA_VERSION = 1;
export const MAX_INFRA_PROJECT_NAME_LENGTH = 120;
export const MAX_INFRA_NODES = 5000;
export const MAX_INFRA_EDGES = 10000;

const parseSchemaVersion = (rawVersion: unknown): number => {
  if (rawVersion === undefined || rawVersion === null) return 0;
  const version = typeof rawVersion === 'number' ? rawVersion : Number(rawVersion);
  if (!Number.isInteger(version)) {
    throw new TypeError('Invalid project schema version');
  }
  if (version < 0) {
    throw new Error('Invalid project schema version');
  }
  if (version > CURRENT_INFRA_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported project schema version ${version} (supported up to ${CURRENT_INFRA_SCHEMA_VERSION})`
    );
  }
  return version;
};

const validateProjectName = (rawName: unknown): string => {
  if (rawName === undefined || rawName === null) return 'Imported Architecture';
  if (typeof rawName !== 'string') {
    throw new TypeError('Project name must be a string');
  }
  const trimmed = rawName.trim();
  if (!trimmed) return 'Imported Architecture';
  if (trimmed.length > MAX_INFRA_PROJECT_NAME_LENGTH) {
    throw new Error(`Project name exceeds maximum length of ${MAX_INFRA_PROJECT_NAME_LENGTH} characters`);
  }
  for (const char of trimmed) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint < 0x20 || codePoint === 0x7f) {
      throw new Error('Project name contains invalid control characters');
    }
  }
  return trimmed;
};

const validateCanvasPayload = (canvasRaw: any): CanvasPayload => {
  if (!canvasRaw || typeof canvasRaw !== 'object') {
    throw new TypeError('Canvas payload must be an object');
  }
  if (canvasRaw.nodes !== undefined && !Array.isArray(canvasRaw.nodes)) {
    throw new TypeError('Canvas nodes must be an array');
  }
  if (canvasRaw.edges !== undefined && !Array.isArray(canvasRaw.edges)) {
    throw new TypeError('Canvas edges must be an array');
  }
  if (Array.isArray(canvasRaw.nodes) && canvasRaw.nodes.length > MAX_INFRA_NODES) {
    throw new Error(`Canvas exceeds maximum of ${MAX_INFRA_NODES} nodes`);
  }
  if (Array.isArray(canvasRaw.edges) && canvasRaw.edges.length > MAX_INFRA_EDGES) {
    throw new Error(`Canvas exceeds maximum of ${MAX_INFRA_EDGES} edges`);
  }
  return canvasRaw;
};

const extractCanvasData = (canvasField: any): CanvasPayload => {
  if (!canvasField) {
    throw new Error('Missing canvas data in project payload');
  }
  if (typeof canvasField === 'string') {
    return validateCanvasPayload(JSON.parse(canvasField));
  }
  if (typeof canvasField === 'object') {
    return validateCanvasPayload(canvasField);
  }
  throw new TypeError('Invalid canvas format: expected JSON string or object');
};

const mapNodesWithStrings = (nodes: any[] = []): any[] => {
  return nodes.map((n: any) => {
    if (!n || typeof n !== 'object') {
      throw new TypeError('Canvas node must be an object');
    }
    if (n.id === undefined || n.id === null || String(n.id).trim() === '') {
      throw new Error('Canvas node is missing an id');
    }
    return {
      ...n,
      id: String(n.id),
      parentId: n.parentId ? String(n.parentId) : undefined,
    };
  });
};

const mapEdgesWithStrings = (edges: any[] = []): any[] => {
  return edges.map((e: any) => {
    if (!e || typeof e !== 'object') {
      throw new TypeError('Canvas edge must be an object');
    }
    if (e.source === undefined || e.source === null || String(e.source).trim() === '') {
      throw new Error('Canvas edge is missing a source');
    }
    if (e.target === undefined || e.target === null || String(e.target).trim() === '') {
      throw new Error('Canvas edge is missing a target');
    }
    return {
      ...e,
      id: String(e.id ?? `${e.source}-${e.target}`),
      source: String(e.source),
      target: String(e.target),
      type: 'custom',
    };
  });
};

/**
 * Parses a project JSON string, hydrates nodes onto the store, and sets currentProject
 * to `{ id: -1, name: data.name || 'Imported Architecture' }`. Returns true on success;
 * on failure logs the error, opens the log modal, and returns false.
 *
 * @param json - Serialized project payload ({ name, canvas }).
 * @returns True when the project was imported, false on any parse/validation error.
 */
export const parseAndHydrateProject = (json: string): boolean => {
  if (!json) return false;
  try {
    const data = JSON.parse(json);
    if (!data || typeof data !== 'object') {
      throw new TypeError('Invalid project file format: root object expected');
    }

    parseSchemaVersion(data.schemaVersion);
    const projectName = validateProjectName(data.name);
    const canvas = extractCanvasData(data.canvas);
    const nodesWithStrings = mapNodesWithStrings(canvas.nodes);
    const edgesWithStrings = mapEdgesWithStrings(canvas.edges);

    const hydratedNodes = hydrateNodes(nodesWithStrings, () => useFlowStore.getState());
    const rawSnapshot = typeof data.canvas === 'string' ? data.canvas : JSON.stringify(data.canvas);

    useFlowStore.setState({
      nodes: hydratedNodes,
      edges: edgesWithStrings,
      currentProject: { id: -1, name: projectName },
      lastSavedSnapshot: rawSnapshot,
    });
    registerEmbeddedResourceLimitItems(hydratedNodes);
    registerEmbeddedHpaItems(hydratedNodes);

    useFlowStore.getState().addLog('info', `Imported architecture "${projectName}" successfully.`, 'System');
    return true;
  } catch (error: any) {
    logger.error('Failed to parse project file', error);
    const errorMsg = error?.message || 'Corrupted or invalid project file format';
    useFlowStore.getState().addLog('error', `Failed to import architecture: ${errorMsg}`, 'System');
    useFlowStore.getState().setLogModalOpen(true);
    return false;
  }
};

/**
 * Hook exposing project file export/import handlers that operate on the given canvas nodes/edges.
 *
 * - `handleExportFile`: exports the current project via `exportProjectFile(projectName, canvasContent, yamlContent)`
 *   (name falls back to 'unnamed-project'; logs on success or failure).
 * - `handleImportFile`: opens `importProjectFile()`, then `parseAndHydrateProject` (returns early when empty).
 *
 * @param nodes - Active canvas nodes.
 * @param edges - Active canvas edges.
 * @returns Object with `handleExportFile` and `handleImportFile` callbacks.
 */
export const useFileSystem = (nodes: Node[], edges: Edge[]) => {
  useEffectExternalFileListener();

  const handleExportFile = useCallback(async () => {
    try {
      const currentProject = useFlowStore.getState().currentProject;
      const projectName = currentProject?.name || 'unnamed-project';
      const canvasContent = JSON.stringify({ nodes, edges });
      const yamlContent = await generateCanvasYaml(nodes, edges);
      const success = await getBackendGateway().exportProjectFile(
        projectName,
        canvasContent,
        yamlContent
      );
      if (success) {
        useFlowStore.getState().addLog('info', `Resource architecture "${projectName}" exported successfully.`, 'System');
      }
    } catch (err: any) {
      logger.error('Failed to export project file', err);
      const errorMsg = err?.message || 'Unknown error occurred while exporting file';
      useFlowStore.getState().addLog('error', `Failed to export architecture: ${errorMsg}`, 'System');
      useFlowStore.getState().setLogModalOpen(true);
    }
  }, [nodes, edges]);

  const handleImportFile = useCallback(async () => {
    try {
      const json = await getBackendGateway().importProjectFile();
      if (!json) return;
      parseAndHydrateProject(json);
    } catch (err: any) {
      logger.error('Failed to import project file', err);
      const errorMsg = err?.message || 'Unknown error occurred while importing file';
      useFlowStore.getState().addLog('error', `Failed to import architecture: ${errorMsg}`, 'System');
      useFlowStore.getState().setLogModalOpen(true);
    }
  }, []);

  return { handleExportFile, handleImportFile };
};

function useEffectExternalFileListener() {
  React.useEffect(() => {
    const off = getBackendGateway().onEvent('open-infra-file', (json: string) => {
      parseAndHydrateProject(json);
    });

    return () => {
      if (typeof off === 'function') off();
    };
  }, []);
}
