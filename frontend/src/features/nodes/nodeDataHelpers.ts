import { K8sNodeData } from '@/types';

/**
 * Sanitizes and clamps numerical resource limits (replicas, minReplicas, maxReplicas) within safe bounds.
 *
 * @param data Node data updates patch
 * @returns Sanitized node data patch
 */
export const sanitizeResourceLimits = (data: Partial<K8sNodeData>): Partial<K8sNodeData> => {
  const res = { ...data };
  const limit = (val: any, min: number, max: number) => Math.max(min, Math.min(max, Number(val)));
  if (res.replicas !== undefined) res.replicas = limit(res.replicas, 0, 1000);
  if (res.minReplicas !== undefined) res.minReplicas = limit(res.minReplicas, 1, 1000);
  if (res.maxReplicas !== undefined) res.maxReplicas = limit(res.maxReplicas, 1, 1000);
  return res;
};

/**
 * Resolves standard Docker container image names based on selected runtime and webserver frameworks.
 *
 * @param runtime Target runtime identifier ('nodejs', 'go', 'python', 'java', 'php')
 * @param webserver Target webserver identifier ('nginx', 'apache')
 * @returns Container image tag string
 */
export const resolveAutoImage = (runtime: string, webserver: string) => {
  if (runtime === 'nodejs') return 'node:18-alpine';
  if (runtime === 'go') return 'golang:1.21-alpine';
  if (runtime === 'python') return 'python:3.11-slim';
  if (runtime === 'java') return 'openjdk:17-jdk-slim';
  if (runtime === 'php') {
    if (webserver === 'nginx') return 'php:8.2-fpm-alpine';
    if (webserver === 'apache') return 'php:8.2-apache';
    return 'php:8.2-cli-alpine';
  }
  if (webserver === 'nginx') return 'nginx:latest';
  if (webserver === 'apache') return 'httpd:latest';
  return 'nginx:latest';
};

/**
 * Automatically updates node container image tag when runtime or webserver settings change.
 *
 * @param targetData Current node data object
 * @param data Incoming data updates
 * @returns Patch object with resolved auto-image tag if auto-image mode is active
 */
export const applyAutoImageLogic = (targetData: K8sNodeData, data: Partial<K8sNodeData>): Partial<K8sNodeData> => {
  if (data.runtime === undefined && data.webserver === undefined) return data;
  const rt = data.runtime ?? targetData.runtime ?? 'none';
  const ws = data.webserver ?? targetData.webserver ?? 'none';
  if (!targetData.image || targetData.isAutoImage) {
    return { ...data, image: resolveAutoImage(rt, ws), isAutoImage: true };
  }
  return data;
};

/**
 * Synchronizes workload status ('ready' vs 'pending') and auto-image properties based on metadata configuration.
 *
 * @param type K8s resource node type
 * @param data Workload data object
 * @returns Updated workload node data patch
 */
export const syncWorkloadMetadata = (type: string, data: Partial<K8sNodeData>): Partial<K8sNodeData> => {
  if (!['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(type)) return data;

  const nextData = { ...data };
  if (data.image) {
    nextData.status = 'ready';
  } else if (data.image === '') {
    nextData.status = 'pending';
  }

  return nextData;
};
