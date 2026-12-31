import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Node } from '@xyflow/react';
import { handleAdminCommands } from '@/features/terminal/commands/adminCommands';
import { handleApplyCommand } from '@/features/terminal/commands/applyCommand';
import {
  handleScaleCommand,
  handleSetImageCommand,
  handleSetResourcesCommand,
} from '@/features/terminal/commands/scaleSetCommands';
import {
  handleRolloutStatusCommand,
  handleRolloutHistoryCommand,
  handleRolloutUndoCommand,
} from '@/features/terminal/commands/rolloutCommands';
import {
  handleDeletePodCommand,
  handleDeleteDeploymentCommand,
  handleDeleteServiceCommand,
} from '@/features/terminal/commands/deleteCommands';
import { handleGetAllCommand } from '@/features/terminal/commands/getAllCommand';
import {
  handleGetRolesCommand,
  handleDescribeRoleCommand,
} from '@/features/terminal/commands/roleCommands';
import {
  handleGetConfigMapsCommand,
  handleDescribeConfigMapCommand,
  handleGetSecretsCommand,
  handleDescribeSecretCommand,
} from '@/features/terminal/commands/secretConfigMapCommands';
import {
  handleDescribeDeploymentCommand,
  handleExecCommand,
} from '@/features/terminal/execCommands';
import type { CommandContext } from '@/features/terminal/commandContext';
import { printNodeEnvironment, printContainerEnv } from '@/features/terminal/log/envPrinters';
import { APP_VERSION, getNextMinorVersion } from '@/constants/config';

describe('terminalCommands', () => {
  let mockCtx: CommandContext;
  let activityLogs: string[];
  let storeState: any;

  beforeEach(() => {
    activityLogs = [];
    storeState = {
      isAdminAuthenticated: false,
      isAwaitingAdminPassword: false,
      simulatedCurrentVersion: APP_VERSION,
      simulatedUpdateInfo: null,
      setSimulatedUpdateInfo: (info: any) => { storeState.simulatedUpdateInfo = info; },
      setSimulatedCurrentVersion: (ver: any) => { storeState.simulatedCurrentVersion = ver; },
    };

    mockCtx = {
      nodes: [
        { id: 'pod-1', type: 'Pod', data: { label: 'my-pod', status: 'ready' } },
        { id: 'deploy-1', type: 'Deployment', data: { label: 'my-dep', replicas: 3, image: 'nginx:latest' } },
        { id: 'role-node', type: 'Pod', data: { label: 'app-pod', roles: [{ name: 'reader-role', rules: [{ resources: ['pods'], apiGroups: [''], verbs: ['get'] }] }] } },
        { id: 'cm-node', type: 'Deployment', data: { label: 'cm-dep', configMaps: [{ name: 'app-cm', configData: [{ key: 'ENV', value: 'prod' }] }, { name: 'empty-cm', configData: [] }] } },
        { id: 'secret-node', type: 'Deployment', data: { label: 'sec-dep', secrets: [{ name: 'app-sec', secretType: 'Opaque', secretData: [{ key: 'PASS', value: 'secret123' }] }, { name: 'empty-sec', secretType: 'Opaque', secretData: [] }] } },
        { id: 'hpa-node', type: 'Deployment', data: { label: 'hpa-dep', hpas: [{ name: 'app-hpa', minReplicas: 2, maxReplicas: 10, targetCPU: 80 }] } },
        { id: 'svc-1', type: 'Service', data: { label: 'my-svc', port: 8080 } },
        { id: 'ing-1', type: 'Ingress', data: { label: 'my-ing', ingressHost: 'app.test' } },
        { id: 'hpa-1', type: 'HPA', data: { label: 'my-hpa', minReplicas: 2, maxReplicas: 8 } },
      ] as any,
      isSimulating: true,
      updateNodeData: vi.fn(),
      addActivityLog: (line: string) => { activityLogs.push(line); },
      deleteNodes: vi.fn(),
      getStoreState: () => storeState,
      setStoreState: (newState: any) => { Object.assign(storeState, newState); },
    };
  });

  describe('Secrets Commands', () => {
    it('handleGetSecretsCommand displays secrets or empty message', () => {
      let handled = handleGetSecretsCommand('kubectl get secret', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('app-sec'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleGetSecretsCommand('kubectl get secrets', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No secrets found'))).toBe(true);

      expect(handleGetSecretsCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleDescribeSecretCommand describes secret with key-value data or not found', () => {
      let handled = handleDescribeSecretCommand('kubectl describe secret app-sec', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:         app-sec'))).toBe(true);
      expect(activityLogs.some(l => l.includes('PASS:'))).toBe(true);

      handled = handleDescribeSecretCommand('kubectl describe secret empty-sec', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('<none>'))).toBe(true);

      handled = handleDescribeSecretCommand('kubectl describe secret missing-sec', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('secret "missing-sec" not found'))).toBe(true);

      expect(handleDescribeSecretCommand('kubectl describe pod my-pod', mockCtx)).toBe(false);
    });

    it('handleDescribeSecretCommand describes all secrets when target name is omitted', () => {
      activityLogs = [];
      let handled = handleDescribeSecretCommand('kubectl describe secret', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:         app-sec'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleDescribeSecretCommand('kubectl describe secrets', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No secrets found'))).toBe(true);
    });
  });


  describe('ConfigMap Commands', () => {
    it('handleGetConfigMapsCommand displays configmaps or empty message', () => {
      let handled = handleGetConfigMapsCommand('kubectl get cm', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('app-cm'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleGetConfigMapsCommand('kubectl get configmap', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No configmaps found'))).toBe(true);

      expect(handleGetConfigMapsCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleDescribeConfigMapCommand describes configmap with key-value data or not found', () => {
      let handled = handleDescribeConfigMapCommand('kubectl describe cm app-cm', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:         app-cm'))).toBe(true);
      expect(activityLogs.some(l => l.includes('ENV:'))).toBe(true);

      handled = handleDescribeConfigMapCommand('kubectl describe cm empty-cm', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('<none>'))).toBe(true);

      handled = handleDescribeConfigMapCommand('kubectl describe cm missing-cm', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('configmap "missing-cm" not found'))).toBe(true);

      expect(handleDescribeConfigMapCommand('kubectl describe pod my-pod', mockCtx)).toBe(false);
    });

    it('handleDescribeConfigMapCommand describes all configmaps when target name is omitted', () => {
      activityLogs = [];
      let handled = handleDescribeConfigMapCommand('kubectl describe cm', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:         app-cm'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleDescribeConfigMapCommand('kubectl describe configmaps', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No configmaps found'))).toBe(true);
    });
  });

  describe('Role & RoleBinding Commands', () => {
    it('handleGetRolesCommand handles rolebindings and roles', () => {
      // Role with assigned users to cover line 659
      mockCtx.nodes.push({ id: 'assigned-role-node', type: 'Pod', data: { label: 'pod-assigned', roles: [{ name: 'assigned-role', assignedUsers: ['alice', 'bob'] }] } } as any);

      let handled = handleGetRolesCommand('kubectl get rolebindings', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('User/alice, User/bob'))).toBe(true);

      handled = handleGetRolesCommand('kubectl get roles', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('reader-role'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleGetRolesCommand('kubectl get rolebindings', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No rolebindings found'))).toBe(true);

      handled = handleGetRolesCommand('kubectl get roles', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No roles found'))).toBe(true);

      expect(handleGetRolesCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleDescribeRoleCommand describes existing or missing role and rolebinding', () => {
      let handled = handleDescribeRoleCommand('kubectl describe role reader-role', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:') && l.includes('reader-role'))).toBe(true);

      handled = handleDescribeRoleCommand('kubectl describe rolebinding reader-role-binding', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('RoleRef:'))).toBe(true);

      handled = handleDescribeRoleCommand('kubectl describe role unknown-role', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('role "unknown-role" not found'))).toBe(true);

      expect(handleDescribeRoleCommand('kubectl describe pod my-pod', mockCtx)).toBe(false);
    });

    it('handleDescribeRoleCommand describes all roles or rolebindings when target name is omitted', () => {
      activityLogs = [];
      let handled = handleDescribeRoleCommand('kubectl describe roles', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('reader-role'))).toBe(true);

      activityLogs = [];
      handled = handleDescribeRoleCommand('kubectl describe rolebindings', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('reader-role-binding'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleDescribeRoleCommand('kubectl describe roles', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No roles found'))).toBe(true);

      handled = handleDescribeRoleCommand('kubectl describe rolebindings', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No rolebindings found'))).toBe(true);
    });
  });

  describe('Deployment & Pod Commands', () => {
    it('handleDescribeDeploymentCommand describes deployment or not found', () => {
      let handled = handleDescribeDeploymentCommand('kubectl describe deployment my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:                   my-dep'))).toBe(true);

      handled = handleDescribeDeploymentCommand('kubectl describe deployment unknown-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleDescribeDeploymentCommand('kubectl describe pod my-pod', mockCtx)).toBe(false);
    });

    it('handleDescribeDeploymentCommand describes all deployments when target name is omitted', () => {
      activityLogs = [];
      let handled = handleDescribeDeploymentCommand('kubectl describe deploy', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('my-dep'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleDescribeDeploymentCommand('kubectl describe deployment', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No deployments found'))).toBe(true);
    });

    it('handleScaleCommand handles scaling deployment, replicaset, or not found', () => {
      let handled = handleScaleCommand('kubectl scale deployment/my-dep --replicas=5', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('deploy-1', { replicas: 5 });

      // Add ReplicaSet node
      mockCtx.nodes.push({ id: 'rs-1', type: 'ReplicaSet', data: { label: 'my-rs', replicas: 2 } } as any);
      handled = handleScaleCommand('kubectl scale replicaset/my-rs --replicas=4', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('rs-1', { replicas: 4 });

      handled = handleScaleCommand('kubectl scale deployment/unknown-dep --replicas=5', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleScaleCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleSetImageCommand initiates rollout or handles missing deployment', () => {
      let handled = handleSetImageCommand('kubectl set image deployment/my-dep app=nginx:1.25', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('deploy-1', expect.objectContaining({ rolloutTargetImage: 'nginx:1.25' }));

      handled = handleSetImageCommand('kubectl set image deployment/unknown-dep app=nginx:1.25', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleSetImageCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleSetImageCommand accepts registry paths, uppercase names and digests', () => {
      const digest = `nginx@sha256:${'a'.repeat(64)}`;

      let handled = handleSetImageCommand(
        'kubectl set image deployment/my-dep web=registry.local:5000/team/Web:v1',
        mockCtx
      );
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith(
        'deploy-1',
        expect.objectContaining({ rolloutTargetImage: 'registry.local:5000/team/Web:v1' })
      );

      mockCtx.updateNodeData = vi.fn();
      handled = handleSetImageCommand(`kubectl set image deployment/my-dep web=${digest}`, mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith(
        'deploy-1',
        expect.objectContaining({ rolloutTargetImage: digest })
      );

      // A bare flag is not an image, so the handler declines the command.
      expect(handleSetImageCommand('kubectl set image deployment/my-dep --record', mockCtx)).toBe(false);
    });

    it('handleSetImageCommand updates Pod images and reports missing pods', () => {
      const podNode: Node = {
        id: 'pod-img',
        type: 'Pod',
        data: { label: 'web-pod', image: 'nginx:latest' },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(podNode);
      mockCtx.overridePrevImage = 'nginx:latest';

      expect(handleSetImageCommand('kubectl set image pod/web-pod web=nginx:1.27', mockCtx)).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('pod-img', { image: 'nginx:1.27' });
      expect(activityLogs.some(l => l.includes('pod/web-pod image updated'))).toBe(true);
      expect(activityLogs.some(l => l.includes('replacing nginx:latest with nginx:1.27'))).toBe(true);

      activityLogs = [];
      expect(handleSetImageCommand('kubectl set image pod/missing-pod web=nginx:1.27', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('Error from server (NotFound): pod "missing-pod" not found'))).toBe(true);
    });

    it('handleSetResourcesCommand updates limits and requests on workloads and pods', () => {
      let handled = handleSetResourcesCommand(
        'kubectl set resources deployment/my-dep --limits=cpu=500m,memory=256Mi',
        mockCtx
      );
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('deploy-1', { cpuLimit: '500m', memoryLimit: '256Mi' });
      expect(activityLogs.some(l => l.includes('deployment.apps/my-dep resource requirements updated'))).toBe(true);

      mockCtx.updateNodeData = vi.fn();
      activityLogs = [];
      handled = handleSetResourcesCommand(
        'kubectl set resources pod/my-pod --requests=cpu=100m,memory=64Mi --limits=cpu=250m',
        mockCtx
      );
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('pod-1', {
        cpuRequest: '100m',
        memoryRequest: '64Mi',
        cpuLimit: '250m',
      });
      expect(activityLogs.some(l => l.includes('pod/my-pod resource requirements updated'))).toBe(true);

      activityLogs = [];
      expect(handleSetResourcesCommand('kubectl set resources deployment/unknown --limits=cpu=1', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown" not found'))).toBe(true);

      activityLogs = [];
      expect(handleSetResourcesCommand('kubectl set resources deployment/my-dep', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('error: at least one of --limits or --requests is required'))).toBe(true);

      expect(handleSetResourcesCommand('kubectl set resources widget/my-widget --limits=cpu=1', mockCtx)).toBe(false);
      expect(handleSetResourcesCommand('kubectl set image deployment/my-dep app=nginx:1.25', mockCtx)).toBe(false);
    });

    it('covers scale and set-image parser early returns and pod image fallback', () => {
      expect(handleScaleCommand('kubectl scale invalid-target --replicas=2', mockCtx)).toBe(false);
      expect(handleScaleCommand('kubectl scale service/my-svc --replicas=2', mockCtx)).toBe(false);
      expect(handleScaleCommand('kubectl scale deployment/my-dep --foo=2', mockCtx)).toBe(false);
      expect(handleScaleCommand('kubectl scale deployment/my-dep --replicas=abc', mockCtx)).toBe(false);

      expect(handleSetImageCommand('kubectl set image invalid-target app=nginx:1', mockCtx)).toBe(false);
      expect(handleSetImageCommand('kubectl set image service/my-svc app=nginx:1', mockCtx)).toBe(false);
      expect(handleSetImageCommand('kubectl set image deployment/my-dep app=', mockCtx)).toBe(true);
      expect(handleSetImageCommand('kubectl set image deployment/my-dep bad$=nginx:1', mockCtx)).toBe(true);

      mockCtx.nodes.push({
        id: 'pod-no-image',
        type: 'Pod',
        data: { label: 'pod-no-img' },
        position: { x: 0, y: 0 },
      } as any);
      mockCtx.overridePrevImage = undefined;
      activityLogs = [];
      expect(handleSetImageCommand('kubectl set image pod/pod-no-img app=redis:7', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('replacing nginx:latest with redis:7'))).toBe(true);
    });

    it('covers resource override parser edge cases and workload targets', () => {
      expect(handleSetResourcesCommand('kubectl set resources invalid-target --limits=cpu=1', mockCtx)).toBe(false);

      activityLogs = [];
      const handled = handleSetResourcesCommand(
        'kubectl set resources deployment/my-dep --limits=cpu=,memory=256Mi,invalid,storage=1Gi --unknown=x extra',
        mockCtx
      );
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalledWith('deploy-1', { memoryLimit: '256Mi' });

      activityLogs = [];
      expect(handleSetResourcesCommand('kubectl set resources deployment/my-dep --limits=storage=1Gi', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('at least one of --limits or --requests is required'))).toBe(true);

      mockCtx.nodes.push(
        { id: 'rs-1', type: 'ReplicaSet', data: { label: 'my-rs' }, position: { x: 0, y: 0 } } as any,
        { id: 'sts-1', type: 'StatefulSet', data: { label: 'my-sts' }, position: { x: 0, y: 0 } } as any
      );
      expect(handleSetResourcesCommand('kubectl set resources rs/my-rs --requests=memory=128Mi', mockCtx)).toBe(true);
      expect(handleSetResourcesCommand('kubectl set resources statefulset/my-sts --limits=cpu=1', mockCtx)).toBe(true);
      expect(handleSetResourcesCommand('kubectl set resources rs/missing-rs --limits=cpu=1', mockCtx)).toBe(true);
    });

    it('handleRolloutStatusCommand checks rollout status or missing deployment', () => {
      let handled = handleRolloutStatusCommand('kubectl rollout status deployment/my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('successfully rolled out'))).toBe(true);

      mockCtx.nodes[1].data.isRollingUpdate = true;
      mockCtx.nodes[1].data.rolloutStatus = 'Updating...';
      handled = handleRolloutStatusCommand('kubectl rollout status deployment/my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Waiting for deployment'))).toBe(true);

      handled = handleRolloutStatusCommand('kubectl rollout status deployment/unknown-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleRolloutStatusCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleRolloutHistoryCommand lists revision history', () => {
      let handled = handleRolloutHistoryCommand('kubectl rollout history deployment/my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('REVISION'))).toBe(true);

      handled = handleRolloutHistoryCommand('kubectl rollout history deployment/unknown-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleRolloutHistoryCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleRolloutUndoCommand undos rollout or handles insufficient revisions', () => {
      mockCtx.nodes[1].data.rolloutRevisions = ['v1', 'v2'];
      let handled = handleRolloutUndoCommand('kubectl rollout undo deployment/my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.updateNodeData).toHaveBeenCalled();

      mockCtx.nodes[1].data.rolloutRevisions = ['v1'];
      activityLogs = [];
      handled = handleRolloutUndoCommand('kubectl rollout undo deployment/my-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No previous revision found'))).toBe(true);

      handled = handleRolloutUndoCommand('kubectl rollout undo deployment/unknown-dep', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "unknown-dep" not found'))).toBe(true);

      expect(handleRolloutUndoCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleDeletePodCommand deletes standalone pod or self-heals deployment pod', () => {
      // Standalone pod deletion
      let handled = handleDeletePodCommand('kubectl delete pod my-pod', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.deleteNodes).toHaveBeenCalledWith([mockCtx.nodes[0]]);

      // Deployment child pod self-healing with sibling pod to cover line 536 (!isNew)
      const childPod1 = { id: 'child-1', type: 'Pod', parentId: 'deploy-1', data: { label: 'my-dep-pod-1' } };
      const childPod2 = { id: 'child-2', type: 'Pod', parentId: 'deploy-1', data: { label: 'my-dep-pod-2' } };
      mockCtx.nodes.push(childPod1 as any, childPod2 as any);

      handled = handleDeletePodCommand('kubectl delete pod my-dep-pod-1', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('[self-healing]'))).toBe(true);

      handled = handleDeletePodCommand('kubectl delete pod unknown-pod', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('pod "unknown-pod" not found'))).toBe(true);

      expect(handleDeletePodCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleGetAllCommand displays all resources when simulating or not', () => {
      let handled = handleGetAllCommand('kubectl get all', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('pod/my-pod'))).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment.apps/my-dep'))).toBe(true);
      expect(activityLogs.some(l => l.includes('service/my-svc'))).toBe(true);
      expect(activityLogs.some(l => l.includes('ingress.networking.k8s.io/my-ing'))).toBe(true);
      expect(activityLogs.some(l => l.includes('horizontalpodautoscaler.autoscaling/my-hpa'))).toBe(true);

      mockCtx.isSimulating = false;
      activityLogs = [];
      handled = handleGetAllCommand('kubectl get all', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('0/1'))).toBe(true);

      expect(handleGetAllCommand('kubectl get pods', mockCtx)).toBe(false);
    });
  });

  describe('Admin Commands', () => {
    it('handles admin login flow and password entry', () => {
      handleAdminCommands('kubesim admin', mockCtx);
      expect(storeState.isAwaitingAdminPassword).toBe(true);

      // Wrong password
      handleAdminCommands('wrongpass', mockCtx);
      expect(storeState.isAdminAuthenticated).toBe(false);

      handleAdminCommands('kubesim admin', mockCtx);
      // Valid password
      handleAdminCommands('admin123', mockCtx);
      expect(storeState.isAdminAuthenticated).toBe(true);

      // Already authenticated
      activityLogs = [];
      handleAdminCommands('kubesim admin', mockCtx);
      expect(activityLogs.some(l => l.includes('Already authenticated'))).toBe(true);
    });

    it('handles admin version simulation commands', () => {
      storeState.isAdminAuthenticated = true;

      // Update to lower version warning (e.g. 0.2 vs 0.4 where compareVersions returns -1)
      handleAdminCommands('try version update 0.2.0', mockCtx);
      expect(activityLogs.some(l => l.includes('Dev-Mode Warning'))).toBe(true);

      // Update to equal version warning (e.g. 0.5.0 vs 0.5.0 where compareVersions returns 0)
      activityLogs = [];
      storeState.simulatedCurrentVersion = '0.5.0';
      handleAdminCommands('try version update 0.5.0', mockCtx);
      expect(activityLogs.some(l => l.includes('Dev-Mode Warning'))).toBe(true);

      // compareVersions where v1 > v2 (e.g. 0.6.0 vs 0.5.0 returning 1)
      activityLogs = [];
      handleAdminCommands('try version update 0.6.0', mockCtx);
      expect(storeState.simulatedUpdateInfo?.latestVersion).toBe('0.6.0');

      // Set current version
      handleAdminCommands('try version current 0.5.0', mockCtx);
      expect(storeState.simulatedCurrentVersion).toBe('0.5.0');

      // Check status
      activityLogs = [];
      handleAdminCommands('try status', mockCtx);
      expect(activityLogs.some(l => l.includes('Current Version: v0.5.0'))).toBe(true);

      // Clear versions
      handleAdminCommands('try version clear', mockCtx);
      expect(storeState.simulatedCurrentVersion).toBeNull();

      handleAdminCommands('try clear', mockCtx);
      expect(storeState.simulatedUpdateInfo).toBeNull();

      // Logout
      handleAdminCommands('exit', mockCtx);
      expect(storeState.isAdminAuthenticated).toBe(false);

      // Re-login and test logout keyword
      storeState.isAdminAuthenticated = true;
      handleAdminCommands('logout', mockCtx);
      expect(storeState.isAdminAuthenticated).toBe(false);
    });

    it('handles admin error cases for invalid semver and unknown try commands', () => {
      storeState.isAdminAuthenticated = true;

      // Unknown try subcommand
      activityLogs = [];
      handleAdminCommands('try unknown-subcommand', mockCtx);
      expect(activityLogs.some(l => l.includes('Unknown command'))).toBe(true);

      // compareVersions return 0 when version strings match exactly
      activityLogs = [];
      storeState.simulatedCurrentVersion = 'v1.0.0';
      handleAdminCommands('try version update v1.0.0', mockCtx);
      expect(activityLogs.some(l => l.includes('Dev-Mode Warning'))).toBe(true);
    });

    it('blocks try commands when unauthenticated', () => {
      activityLogs = [];
      handleAdminCommands('try status', mockCtx);
      expect(activityLogs.some(l => l.includes('Admin mode is inactive'))).toBe(true);
    });
  });

  describe('handleApplyCommand and edge cases', () => {
    it('handleApplyCommand outputs created resources or empty message', () => {
      let handled = handleApplyCommand('kubectl apply -f k8s-manifest.yaml', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment.apps/my-dep created'))).toBe(true);
      expect(activityLogs.some(l => l.includes('ingress.networking.k8s.io/my-ing created'))).toBe(true);

      mockCtx.nodes = [];
      activityLogs = [];
      handled = handleApplyCommand('kubectl apply -f k8s-manifest.yaml', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('No resources defined in the manifest.'))).toBe(true);

      expect(handleApplyCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('handleDeletePodCommand deletes pod inside a non-Deployment parent (e.g. Namespace)', () => {
      const nsPod = { id: 'ns-pod-1', type: 'Pod', parentId: 'ns-1', data: { label: 'ns-pod' } };
      mockCtx.nodes = [nsPod as any, { id: 'ns-1', type: 'Namespace', data: {} } as any];

      const handled = handleDeletePodCommand('kubectl delete pod ns-pod', mockCtx);
      expect(handled).toBe(true);
      expect(mockCtx.deleteNodes).toHaveBeenCalledWith([nsPod]);
    });

    it('processVersionCurrentCmd queries current version when target version is missing', () => {
      storeState.isAdminAuthenticated = true;
      activityLogs = [];
      handleAdminCommands('try version current', mockCtx);
      expect(activityLogs.some(l => l.includes('Current assumed version'))).toBe(true);
    });

    it('covers all remaining terminalCommands uncovered conditions', () => {
      // 1. getResourceGroup via handleApplyCommand for HPA, ReplicaSet, Ingress, Pod
      mockCtx.nodes = [
        { id: 'hpa-node', type: 'HPA', data: { label: 'my-hpa' } },
        { id: 'rs-node', type: 'ReplicaSet', data: { label: 'my-rs' } },
        { id: 'ing-node', type: 'Ingress', data: { label: 'my-ing' } },
        { id: 'pod-node-unlabelled', type: 'Pod', data: {} } // n.data.label is missing -> falls back to n.id
      ] as any;
      activityLogs = [];
      handleApplyCommand('kubectl apply -f manifest.yaml', mockCtx);
      expect(activityLogs.some(l => l.includes('hpa.autoscaling/my-hpa created'))).toBe(true);
      expect(activityLogs.some(l => l.includes('replicaset.apps/my-rs created'))).toBe(true);
      expect(activityLogs.some(l => l.includes('ingress.networking.k8s.io/my-ing created'))).toBe(true);
      expect(activityLogs.some(l => l.includes('pod/pod-node-unlabelled created'))).toBe(true);

      // 2. Secret matching by s.id, missing s.type (Opaque fallback), and missing n.data.label (n.id fallback)
      mockCtx.nodes = [{ id: 'unlabelled-sec-owner', type: 'Pod', data: { secrets: [{ id: 'sec-id-123', name: 'Secret-By-ID', secretData: [{ key: 'KEY' }] }] } }] as any;
      activityLogs = [];
      handleDescribeSecretCommand('kubectl describe secret sec-id-123', mockCtx);
      expect(activityLogs.some(l => l.includes('Name:         Secret-By-ID'))).toBe(true);
      expect(activityLogs.some(l => l.includes('Type:         Opaque'))).toBe(true);
      expect(activityLogs.some(l => l.includes('Attached To:  unlabelled-sec-owner'))).toBe(true);

      // Secret data entry with missing value (0 bytes fallback)
      mockCtx.nodes = [{ id: 'owner1', type: 'Pod', data: { secrets: [{ id: 'sec-null-val', name: 'sec-null-val', secretData: [{ key: 'EMPTY_KEY', value: null }] }] } }] as any;
      activityLogs = [];
      handleDescribeSecretCommand('kubectl describe secret sec-null-val', mockCtx);
      expect(activityLogs.some(l => l.includes('EMPTY_KEY: 0 bytes'))).toBe(true);

      // 3. ConfigMap matching by cm.id and missing n.data.label (n.id fallback)
      mockCtx.nodes = [{ id: 'unlabelled-cm-owner', type: 'Pod', data: { configMaps: [{ id: 'cm-id-456', name: 'CM-By-ID', configData: [{ key: 'PORT', value: '8080' }] }] } }] as any;
      activityLogs = [];
      handleDescribeConfigMapCommand('kubectl describe cm cm-id-456', mockCtx);
      expect(activityLogs.some(l => l.includes('Name:         CM-By-ID'))).toBe(true);
      expect(activityLogs.some(l => l.includes('Attached To:  unlabelled-cm-owner'))).toBe(true);

      // 4. compareVersions semver parsing edge cases (equal semver returning 0, non-numeric parts, default version fallbacks)
      storeState.isAdminAuthenticated = true;
      storeState.simulatedCurrentVersion = 'v1.0.0';
      activityLogs = [];
      handleAdminCommands('try version update v1.0.0', mockCtx); // compareVersions('1.0.0', '1.0.0') returns 0 -> line 238
      expect(activityLogs.some(l => l.includes('Dev-Mode Warning'))).toBe(true);

      storeState.simulatedCurrentVersion = undefined; // falls back to APP_VERSION
      activityLogs = [];
      handleAdminCommands('try version update', mockCtx); // targetVersion falls back to getNextMinorVersion(APP_VERSION)
      const expectedTarget = getNextMinorVersion(APP_VERSION);
      expect(activityLogs.some(l => l.includes(`Simulated New Version v${expectedTarget} Available`))).toBe(true);

      // processVersionCurrentCmd clearing updateInfo when latestVersion <= targetVersion
      storeState.simulatedUpdateInfo = { latestVersion: '0.5.0', releaseUrl: 'http://test' };
      handleAdminCommands('try version current 0.6.0', mockCtx);
      expect(storeState.simulatedUpdateInfo).toBeNull();

      // 5. Admin command keywords: try clear, try update clear, admin logout
      storeState.isAdminAuthenticated = true;
      handleAdminCommands('try clear', mockCtx);
      expect(storeState.simulatedCurrentVersion).toBeNull();

      storeState.isAdminAuthenticated = true;
      handleAdminCommands('try update clear', mockCtx);
      expect(storeState.simulatedCurrentVersion).toBeNull();

      storeState.isAdminAuthenticated = true;
      handleAdminCommands('admin logout', mockCtx);
      expect(storeState.isAdminAuthenticated).toBe(false);

      // 6. Admin mode active: help command vs non-help commands
      storeState.isAdminAuthenticated = true;
      expect(handleAdminCommands('help', mockCtx)).toBe(false);

      activityLogs = [];
      expect(handleAdminCommands('kubectl get pods', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('You are currently in Admin Mode'))).toBe(true);

      // Admin command dispatch returning false for handleAdminCommands line 361
      storeState.isAdminAuthenticated = false;
      storeState.isAwaitingAdminPassword = false;
      expect(handleAdminCommands('kubectl get pods', mockCtx)).toBe(false);

      // handleAdminCommands line 238 compareVersions equal version check
      storeState.isAdminAuthenticated = true;
      storeState.simulatedCurrentVersion = '1.0.0';
      activityLogs = [];
      handleAdminCommands('try version update 1.0.0', mockCtx);
      expect(activityLogs.some(l => l.includes('Dev-Mode Warning'))).toBe(true);

      // 7. handleDescribeRoleDetails with assignedUsers.length === 0 in rolebinding describe
      mockCtx.nodes = [{ id: 'unassigned-role-owner', type: 'Pod', data: { roles: [{ id: 'r-unassigned', name: 'unassigned-role', assignedUsers: [] }] } }] as any;
      activityLogs = [];
      handleDescribeRoleCommand('kubectl describe rolebinding unassigned-role-binding', mockCtx);
      expect(activityLogs.some(l => l.includes('<none>'))).toBe(true);

      // Rolebindings describe all with zero assignedUsers
      activityLogs = [];
      handleDescribeRoleCommand('kubectl describe rolebindings', mockCtx);
      expect(activityLogs.some(l => l.includes('ServiceAccount/default'))).toBe(true);

      // 7b. Role with assignedUsers in describe role and rolebindings
      mockCtx.nodes = [{ id: 'assigned-role-owner', type: 'Pod', data: { label: 'pod1', roles: [{ id: 'r-assigned', name: 'assigned-role', assignedUsers: ['alice', 'bob'] }] } }] as any;
      activityLogs = [];
      handleDescribeRoleCommand('kubectl describe rolebinding assigned-role-binding', mockCtx);
      expect(activityLogs.some(l => l.includes('Kind: User, Name: alice'))).toBe(true);

      activityLogs = [];
      handleDescribeRoleCommand('kubectl describe rolebindings', mockCtx);
      expect(activityLogs.some(l => l.includes('User/alice'))).toBe(true);

      // 8. handleDescribeDeploymentCommand default fallbacks (replicas = 1, image = 'nginx:latest')
      mockCtx.nodes = [
        { id: 'dep-no-data', type: 'Deployment', data: {} }
      ] as any;
      activityLogs = [];
      handleDescribeDeploymentCommand('kubectl describe deploy', mockCtx);
      expect(activityLogs.some(l => l.includes('1 desired | 1 updated | 1 total'))).toBe(true);

      activityLogs = [];
      handleDescribeDeploymentCommand('kubectl describe deploy dep-no-data', mockCtx);
      expect(activityLogs.some(l => l.includes('nginx:latest'))).toBe(true);

      // 9. handleGetAllCommand with service missing port (falls back to 80) and attached HPA
      mockCtx.nodes = [
        { id: 'svc-no-port', type: 'Service', data: { label: 'no-port-svc' } },
        { id: 'owner-hpa', type: 'Deployment', data: { label: 'owner-dep', hpas: [{ name: 'att-hpa', minReplicas: 1, maxReplicas: 5 }] } }
      ] as any;
      activityLogs = [];
      handleGetAllCommand('kubectl get all', mockCtx);
      expect(activityLogs.some(l => l.includes('80/TCP'))).toBe(true);
      expect(activityLogs.some(l => l.includes('att-hpa'))).toBe(true);
    });
  });

  describe('uncovered branches and fallback coverage', () => {
    it('covers syncDeployment get store callback and self-healing pod onDelete', () => {
      let savedState: any;
      storeState.deleteNodes = vi.fn();
      mockCtx.setStoreState = (state: any) => {
        savedState = state;
        Object.assign(storeState, state);
      };
      const childPod = { id: 'child-heal', type: 'Pod', parentId: 'deploy-1', data: { label: 'heal-pod' } };
      mockCtx.nodes.push(childPod as any);
      storeState.nodes = mockCtx.nodes;
      handleDeletePodCommand('kubectl delete pod heal-pod', mockCtx);
      const replacementPod = savedState?.nodes?.find((n: any) => n.parentId === 'deploy-1' && n.type === 'Pod');
      replacementPod?.data?.onDelete?.();
      expect(storeState.deleteNodes).toHaveBeenCalled();
    });

    it('covers handleGetSecretsCommand with non-array secretData and handleDescribeSecretCommand fallbacks', () => {
      const secretNodeNoData: Node = {
        id: 'sec-no-data',
        type: 'Deployment',
        data: {
          secrets: [{ name: 'no-data-sec', secretData: null as any }, { name: 'fallback-type-sec', type: '' as any, secretData: null as any }]
        },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(secretNodeNoData);
      const getResult = handleGetSecretsCommand('kubectl get secrets', mockCtx);
      expect(getResult).toBe(true);

      const descResult = handleDescribeSecretCommand('kubectl describe secret fallback-type-sec', mockCtx);
      expect(descResult).toBe(true);
      expect(activityLogs.some(l => l.includes('Opaque'))).toBe(true);
    });

    it('covers handleGetConfigMapsCommand with non-array configData and handleDescribeConfigMapCommand fallbacks', () => {
      const cmNodeNoData: Node = {
        id: 'cm-no-data',
        type: 'Deployment',
        data: {
          configMaps: [{ name: 'no-data-cm', configData: null as any }]
        },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(cmNodeNoData);
      const getResult = handleGetConfigMapsCommand('kubectl get cm', mockCtx);
      expect(getResult).toBe(true);

      const descResult = handleDescribeConfigMapCommand('kubectl describe cm no-data-cm', mockCtx);
      expect(descResult).toBe(true);
      expect(activityLogs.some(l => l.includes('cm-no-data'))).toBe(true);
    });

    it('covers handleAdminCommands try status with updateInfo and fallback version', () => {
      storeState.isAdminAuthenticated = true;
      storeState.simulatedCurrentVersion = '';
      const nextMinor = getNextMinorVersion(APP_VERSION);
      storeState.simulatedUpdateInfo = { latestVersion: nextMinor };
      let result = handleAdminCommands('try status', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes(`v${nextMinor}`))).toBe(true);
      expect(activityLogs.some(l => l.includes(`Current Version: v${APP_VERSION}`))).toBe(true);

      // Branch 62[1] at line 305: updateInfo is null
      storeState.simulatedUpdateInfo = null;
      result = handleAdminCommands('try status', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('None'))).toBe(true);
    });

    it('covers handleScaleCommand for ReplicaSet and nodes without label and overridePrevReplicas', () => {
      const rsNode: Node = {
        id: 'rs-scale',
        type: 'ReplicaSet',
        data: { replicas: undefined },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(rsNode);
      // Branch 76[2] at line 378: overridePrevReplicas undefined, replicas undefined -> fallback 0
      mockCtx.overridePrevReplicas = undefined;
      let result = handleScaleCommand('kubectl scale rs/rs-scale --replicas=5', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('replicaset.apps/rs-scale scaled'))).toBe(true);

      // Line 384: not found ReplicaSet
      result = handleScaleCommand('kubectl scale rs/non-existent-rs --replicas=3', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('replicaset "non-existent-rs" not found'))).toBe(true);
    });

    it('covers handleSetImageCommand with overridePrevImage and missing label and replicas', () => {
      const depNoLabel: Node = {
        id: 'dep-no-label',
        type: 'Deployment',
        data: {}, // no image -> fallback nginx:latest
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(depNoLabel);
      // Branch 82[2] at line 403: overridePrevImage undefined, image undefined -> fallback nginx:latest
      mockCtx.overridePrevImage = undefined;
      const result = handleSetImageCommand('kubectl set image deployment/dep-no-label app=new-img:2.0', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment.apps/dep-no-label image updated'))).toBe(true);
    });

    it('covers handleRolloutStatusCommand with missing rolloutStatus and missing label', () => {
      const depRolling: Node = {
        id: 'dep-rolling-no-label',
        type: 'Deployment',
        data: { isRollingUpdate: true },
        position: { x: 0, y: 0 }
      };
      const depSuccessNoLabel: Node = {
        id: 'dep-success-no-label',
        type: 'Deployment',
        data: { isRollingUpdate: false },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(depRolling, depSuccessNoLabel);
      let result = handleRolloutStatusCommand('kubectl rollout status deployment/dep-rolling-no-label', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('Updating replicas...'))).toBe(true);

      result = handleRolloutStatusCommand('kubectl rollout status deployment/dep-success-no-label', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('dep-success-no-label" successfully rolled out'))).toBe(true);
    });

    it('covers handleRolloutHistoryCommand and handleRolloutUndoCommand fallbacks without label or revisions', () => {
      const depNoRevs: Node = {
        id: 'dep-no-revs',
        type: 'Deployment',
        data: {},
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(depNoRevs);
      let result = handleRolloutHistoryCommand('kubectl rollout history deployment/dep-no-revs', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('nginx:latest'))).toBe(true);

      // Branch 99[1] at line 478: rolloutRevisions is undefined -> fallback []
      result = handleRolloutUndoCommand('kubectl rollout undo deployment/dep-no-revs', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('No previous revision found'))).toBe(true);

      depNoRevs.data = { rolloutRevisions: ['v1', 'v2'] };
      result = handleRolloutUndoCommand('kubectl rollout undo deployment/dep-no-revs', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('dep-no-revs rolled back to revision 1'))).toBe(true);
    });

    it('covers handleDeletePodCommand for pod without label', () => {
      const podNoLabel: Node = { id: 'pod-no-label', type: 'Pod', data: {}, position: { x: 0, y: 0 } };
      mockCtx.nodes.push(podNoLabel);
      const result = handleDeletePodCommand('kubectl delete pod pod-no-label', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('pod "pod-no-label" deleted'))).toBe(true);
    });

    it('covers handleGetAllCommand edge cases with missing labels and empty resource lists', () => {
      mockCtx.nodes = [
        { id: 'pod-raw', type: 'Pod', data: { status: 'Running' }, position: { x: 0, y: 0 } },
        { id: 'ing-raw', type: 'Ingress', data: {}, position: { x: 0, y: 0 } },
      ];
      let result = handleGetAllCommand('kubectl get all', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('pod/pod-raw'))).toBe(true);
      expect(activityLogs.some(l => l.includes('localhost'))).toBe(true);

      mockCtx.nodes = [
        {
          id: 'dep-raw',
          type: 'Deployment',
          data: {
            hpas: [{ name: 'attached-hpa' }],
          },
          position: { x: 0, y: 0 }
        },
        { id: 'svc-raw', type: 'Service', data: {}, position: { x: 0, y: 0 } },
        { id: 'hpa-raw', type: 'HPA', data: {}, position: { x: 0, y: 0 } },
      ];
      result = handleGetAllCommand('kubectl get all', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment.apps/dep-raw'))).toBe(true);
      expect(activityLogs.some(l => l.includes('service/svc-raw'))).toBe(true);
      expect(activityLogs.some(l => l.includes('hpa-raw'))).toBe(true);
    });

    it('covers handleDescribeRoleCommand with assigned users and empty rule properties and describe roles list', () => {
      const roleNode: Node = {
        id: 'r-node',
        type: 'Pod',
        data: {
          roles: [{ name: 'full-role', assignedUsers: ['alice', 'bob'], rules: [{}] }]
        },
        position: { x: 0, y: 0 }
      };
      mockCtx.nodes.push(roleNode);
      let result = handleDescribeRoleCommand('kubectl describe role full-role', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('alice, bob'))).toBe(true);
      expect(activityLogs.some(l => l.includes('""'))).toBe(true);

      result = handleDescribeRoleCommand('kubectl describe roles', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('alice, bob'))).toBe(true);
    });

    it('covers handleDescribeRoleCommand for missing rolebinding and rb aliases', () => {
      let result = handleDescribeRoleCommand('kubectl describe rolebinding non-existent-rb', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('rolebinding "non-existent-rb" not found'))).toBe(true);

      result = handleDescribeRoleCommand('kubectl describe rb non-existent-rb', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('rolebinding "non-existent-rb" not found'))).toBe(true);
    });

    it('covers handleDescribeDeploymentCommand when isSimulating is false', () => {
      mockCtx.isSimulating = false;
      const result = handleDescribeDeploymentCommand('kubectl describe deployment my-dep', mockCtx);
      expect(result).toBe(true);
      expect(activityLogs.some(l => l.includes('0 available'))).toBe(true);
    });
  });

    it('handleExecCommand executes env and shell inspection on workloads', () => {
      // 1. Non-matching command
      expect(handleExecCommand('kubectl get pods', mockCtx)).toBe(false);

      // 2. Pod not found
      activityLogs = [];
      const notFoundRes = handleExecCommand('kubectl exec non-existent-pod -- env', mockCtx);
      expect(notFoundRes).toBe(true);
      expect(activityLogs.some(l => l.includes('pods "non-existent-pod" not found'))).toBe(true);

      // 3. Shell session (sh / bash)
      activityLogs = [];
      const shellRes = handleExecCommand('kubectl exec my-pod -- sh', mockCtx);
      expect(shellRes).toBe(true);
      expect(activityLogs.some(l => l.includes('Connected to container "app-container" in pod "my-pod"'))).toBe(true);

      // 4. Print env with ConfigMap & Secret attached
      mockCtx.nodes = [
        {
          id: 'env-pod',
          type: 'Pod',
          data: {
            label: 'env-pod',
            image: 'my-custom-app:v1',
            configMaps: [{ id: 'cm1', name: 'app-cfg', configData: [{ key: 'PORT', value: '8080' }] }],
            secrets: [{ id: 's1', name: 'app-sec', secretData: [{ key: 'DB_PASSWORD', value: 'secret123' }] }]
          }
        } as any
      ];
      activityLogs = [];
      const envRes = handleExecCommand('kubectl exec env-pod -- env', mockCtx);
      expect(envRes).toBe(true);
      expect(activityLogs.some(l => l.includes('HOSTNAME=env-pod'))).toBe(true);
      expect(activityLogs.some(l => l.includes('PORT=8080'))).toBe(true);
      expect(activityLogs.some(l => l.includes('DB_PASSWORD=secret123'))).toBe(true);

      // 5. Shell session with bash and exec without subcmd (defaults to env)
      activityLogs = [];
      expect(handleExecCommand('kubectl exec -it env-pod -- bash', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('Connected to container "app-container" in pod "env-pod"'))).toBe(true);

      activityLogs = [];
      expect(handleExecCommand('kubectl exec env-pod env', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('HOSTNAME=env-pod'))).toBe(true);

      activityLogs = [];
      expect(handleExecCommand('kubectl exec env-pod', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('HOSTNAME=env-pod'))).toBe(true);
    });

    it('printNodeEnvironment prints environment variables and handles empty fallback', () => {
      const logs: string[] = [];
      const logger = (line: string) => logs.push(line);

      // Empty data
      printNodeEnvironment({}, logger);
      expect(logs).toContain('    Environment:  <none>');

      // With ConfigMap & Secret
      logs.length = 0;
      printNodeEnvironment({
        configMaps: [{ name: 'cfg', configData: [{ key: 'HTTP_PORT', value: '80' }] }],
        secrets: [{ name: 'sec', secretData: [{ key: 'API_KEY', value: 'abc' }] }]
      }, logger);
      expect(logs.some(l => l.includes("HTTP_PORT:  <set to the key 'HTTP_PORT' of config map 'cfg'>"))).toBe(true);
      expect(logs.some(l => l.includes("API_KEY:  <set to the key 'API_KEY' in secret 'sec'>"))).toBe(true);
    });

    it('covers getNodeData fallback on line 7 when node.data is undefined', () => {
      const secretNode: any = {
        id: 'secret-owner',
        _called: false,
        get data() {
          if (!this._called) {
            return {
              secrets: [
                {
                  get name() {
                    secretNode._called = true;
                    return 'test-secret';
                  },
                  secretData: []
                }
              ]
            };
          }
          return undefined;
        }
      };
      mockCtx.nodes = [secretNode];
      activityLogs = [];
      const handled = handleDescribeSecretCommand('kubectl describe secret test-secret', mockCtx);
      expect(handled).toBe(true);
      expect(activityLogs.some(l => l.includes('Name:         test-secret'))).toBe(true);
      expect(activityLogs.some(l => l.includes('Attached To:  secret-owner'))).toBe(true);
    });

  describe('delete and get all coverage', () => {
    it('deletes deployments/statefulsets with label fallback and not-found errors', () => {
      mockCtx.nodes = [
        { id: 'dep-1', type: 'Deployment', data: { label: 'my-dep' } },
        { id: 'sts-1', type: 'StatefulSet', data: {} },
      ] as any;

      expect(handleDeleteDeploymentCommand('kubectl delete deployment my-dep', mockCtx)).toBe(true);
      expect(mockCtx.deleteNodes).toHaveBeenCalled();
      expect(handleDeleteDeploymentCommand('kubectl delete sts sts-1', mockCtx)).toBe(true);
      expect(handleDeleteDeploymentCommand('kubectl delete deployment ghost', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('deployment "ghost" not found'))).toBe(true);
      expect(handleDeleteDeploymentCommand('kubectl get pods', mockCtx)).toBe(false);
    });

    it('deletes services with label fallback and not-found errors', () => {
      mockCtx.nodes = [
        { id: 'svc-1', type: 'Service', data: { label: 'my-svc' } },
        { id: 'svc-2', type: 'Service', data: {} },
      ] as any;

      expect(handleDeleteServiceCommand('kubectl delete service my-svc', mockCtx)).toBe(true);
      expect(handleDeleteServiceCommand('kubectl delete service svc-2', mockCtx)).toBe(true);
      expect(handleDeleteServiceCommand('kubectl delete service ghost', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('service "ghost" not found'))).toBe(true);
      expect(handleDeleteServiceCommand('kubectl get svc', mockCtx)).toBe(false);
    });

    it('prints statefulsets, namespaces, and PVCs with value fallbacks', () => {
      mockCtx.nodes = [
        { id: 'sts-1', type: 'StatefulSet', data: { label: 'db', replicas: 2 } },
        { id: 'sts-2', type: 'StatefulSet', data: {} },
        { id: 'ns-1', type: 'Namespace', data: { label: 'prod', status: 'Active' } },
        { id: 'ns-2', type: 'Namespace', data: {} },
        { id: 'pvc-1', type: 'PVC', data: { label: 'data', storageCapacity: '5Gi', pvcStatus: 'Bound', accessMode: 'ReadWriteOnce' } },
        { id: 'pvc-2', type: 'PVC', data: { size: '10Gi', accessMode: ['ReadWriteMany'] } },
        { id: 'pvc-3', type: 'PVC', data: {} },
      ] as any;

      expect(handleGetAllCommand('kubectl get all', mockCtx)).toBe(true);
      expect(activityLogs.some(l => l.includes('db'))).toBe(true);
      expect(activityLogs.some(l => l.includes('prod'))).toBe(true);
      expect(activityLogs.some(l => l.includes('5Gi'))).toBe(true);
      expect(activityLogs.some(l => l.includes('10Gi'))).toBe(true);
      expect(activityLogs.some(l => l.includes('ReadWriteMany'))).toBe(true);

      // Not simulating path uses 0 ready replicas.
      mockCtx.isSimulating = false;
      expect(handleGetAllCommand('kubectl get all', mockCtx)).toBe(true);
    });
  });
});

