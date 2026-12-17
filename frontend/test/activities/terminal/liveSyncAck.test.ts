import { describe, it, expect } from 'vitest';
import { formatLiveSyncAck } from '@/activities/terminal/liveSyncAck';

describe('formatLiveSyncAck', () => {
  it('formats create commands with kubectl resource display names', () => {
    expect(formatLiveSyncAck('kubectl create configmap app-cm --from-literal=attachedTo=web-dep'))
      .toBe('configmap/app-cm created');
    expect(formatLiveSyncAck('kubectl create secret generic db-sec --type=Opaque'))
      .toBe('secret/db-sec created');
    expect(formatLiveSyncAck('kubectl create role reader --verb=get,list,watch --resource=pods'))
      .toBe('role.rbac.authorization.k8s.io/reader created');
    expect(formatLiveSyncAck('kubectl create deployment web-dep'))
      .toBe('deployment.apps/web-dep created');
    expect(formatLiveSyncAck('kubectl create service web-svc'))
      .toBe('service/web-svc created');
  });

  it('formats autoscale, expose and delete acknowledgments', () => {
    expect(formatLiveSyncAck('kubectl autoscale deployment/web-dep --name=app-hpa --min=2 --max=8 --cpu-percent=75'))
      .toBe('horizontalpodautoscaler.autoscaling/app-hpa autoscaled');
    expect(formatLiveSyncAck('kubectl expose deployment/web-dep --name=web-svc'))
      .toBe('service/web-svc exposed');
    expect(formatLiveSyncAck('kubectl delete configmap app-cm'))
      .toBe('configmap/app-cm deleted');
    expect(formatLiveSyncAck('kubectl delete replicaset web-rs'))
      .toBe('replicaset.apps/web-rs deleted');
  });

  it('falls back to a generic acknowledgment for unknown shapes', () => {
    expect(formatLiveSyncAck('kubectl custom-action foo')).toBe('Applied from canvas: kubectl custom-action foo');
    expect(formatLiveSyncAck('kubectl autoscale deployment/web-dep')).toBe('Applied from canvas: kubectl autoscale deployment/web-dep');
    expect(formatLiveSyncAck('kubectl expose deployment/web-dep')).toBe('Applied from canvas: kubectl expose deployment/web-dep');
  });
});
