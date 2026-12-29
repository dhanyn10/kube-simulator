import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { buildYamlRunbook, getStepsByStage } from '@/features/manifest/yamlRunbookBuilder';
import { analyzeLocalTestReadiness } from '@/features/manifest/yamlReadinessWarnings';
import { buildPortForwardStep } from '@/features/manifest/yamlRunbookLocalSteps';
import { getLocalPodCeiling } from '@/features/manifest/yamlReadinessPolicy';
import { WORKLOAD_KINDS } from '@/features/manifest/yamlManifestModel';
import type { YamlRunbookStep } from '@/features/manifest/yamlRunbookModel';

const stepById = (steps: ReturnType<typeof buildYamlRunbook>, id: string) =>
  steps.find((step) => step.id === id);

const READY_YAML = [
  'apiVersion: v1',
  'kind: Pod',
  'metadata:',
  '  name: web',
  '  labels:',
  '    app: web',
  'spec:',
  '  containers:',
  '    - name: web',
  '      image: nginx:latest',
  '      ports:',
  '        - containerPort: 80',
  '---',
  'apiVersion: v1',
  'kind: Service',
  'metadata:',
  '  name: web-svc',
  'spec:',
  '  selector:',
  '    app: web',
  '  ports:',
  '    - port: 80',
  '      targetPort: 80',
].join('\n');

describe('buildYamlRunbook', () => {
  it('returns no steps for empty or unparseable content', () => {
    expect(buildYamlRunbook('')).toEqual([]);
    expect(buildYamlRunbook('not: [valid: yaml')).toEqual([]);
  });

  it('deduplicates ingress notes, ingress URLs, and non-HTTP image notes', () => {
    const ingressRoute = { host: 'app.example.com', path: '/', tlsSecretName: 'tls' };
    const step = buildPortForwardStep(
      [{ serviceName: 'ingress-svc', port: 80 }],
      ['ingress-svc'],
      [ingressRoute, { ...ingressRoute }],
      ['redis:7', 'redis:7']
    );

    expect(step?.urls).toEqual(['http://app.example.com:80/']);
    expect(step?.notes?.filter((note) => note.includes('Point DNS'))).toHaveLength(1);
    expect(step?.notes?.filter((note) => note.includes('not an HTTP server'))).toHaveLength(1);
  });

  it('always includes docker-desktop context, save, apply, verify, and port-forward steps', () => {
    const steps = buildYamlRunbook(READY_YAML);

    expect(steps.map((step) => step.id)).toEqual([
      'docker-desktop-context',
      'save-manifest',
      'apply-manifest',
      'verify-resources',
      'port-forward',
      'cleanup',
    ]);
    expect(stepById(steps, 'docker-desktop-context')?.commands).toEqual([
      { command: 'kubectl config use-context docker-desktop' },
    ]);
    expect(stepById(steps, 'apply-manifest')?.commands).toEqual([
      { command: 'kubectl apply -f infra.yaml' },
    ]);
    expect(stepById(steps, 'verify-resources')?.commands[0].command).toBe('kubectl get all');
    expect(stepById(steps, 'cleanup')?.commands).toEqual([
      { command: 'kubectl delete -f infra.yaml' },
    ]);
    expect(stepById(steps, 'browser-test-warnings')).toBeUndefined();
  });

  it('adds a port-forward command and localhost URL for each Service port', () => {
    const content = READY_YAML.replace('  name: web-svc', '  name: web-svc\n  namespace: production');
    const step = stepById(buildYamlRunbook(content), 'port-forward');

    expect(step?.commands).toEqual([
      { command: 'kubectl port-forward svc/web-svc 8080:80 -n production' },
    ]);
    expect(step?.urls).toEqual(['http://localhost:8080']);
  });

  it('provides native direct URLs and notes for LoadBalancer services in Docker Desktop', () => {
    const content = READY_YAML.replace(
      'spec:\n  selector:',
      'spec:\n  type: LoadBalancer\n  selector:'
    );
    const step = stepById(buildYamlRunbook(content), 'port-forward');

    expect(step?.urls).toEqual(['http://localhost:80', 'http://localhost:8080']);
    expect(step?.commands).toEqual([
      { command: 'kubectl port-forward svc/web-svc 8080:80' },
    ]);
    expect(step?.description).toContain('Docker Desktop natively routes LoadBalancer and NodePort services');
    const note = step?.notes?.join(' ') || '';
    expect(note).toContain('Service web-svc is a LoadBalancer');
    expect(note).toContain('http://localhost:80');
  });

  it('provides native direct URL for NodePort services with explicit nodePort', () => {
    const content = READY_YAML.replace(
      'spec:\n  selector:',
      'spec:\n  type: NodePort\n  selector:'
    ).replace(
      '      targetPort: 80',
      '      targetPort: 80\n      nodePort: 30080'
    );
    const step = stepById(buildYamlRunbook(content), 'port-forward');

    expect(step?.urls).toEqual(['http://localhost:30080', 'http://localhost:8080']);
    const note = step?.notes?.join(' ') || '';
    expect(note).toContain('Service web-svc is a NodePort');
    expect(note).toContain('http://localhost:30080');
  });

  it('explains dynamic port assignment for NodePort services without explicit nodePort', () => {
    const content = READY_YAML.replace(
      'spec:\n  selector:',
      'spec:\n  type: NodePort\n  selector:'
    );
    const step = stepById(buildYamlRunbook(content), 'port-forward');

    expect(step?.urls).toEqual(['http://localhost:8080']);
    const note = step?.notes?.join(' ') || '';
    expect(note).toContain('dynamic port (30000-32767)');
  });

  it('creates a namespace step that ignores system namespaces and sorts the rest', () => {
    const content = [
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: api',
      '  namespace: production',
      '---',
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: cache',
      '  namespace: staging',
      '---',
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: system',
      '  namespace: kube-system',
      '---',
      'apiVersion: v1',
      'kind: Namespace',
      'metadata:',
      '  name: production',
      '---',
      'apiVersion: v1',
      'kind: Namespace',
      'metadata:',
      '  name: default',
    ].join('\n');

    const step = stepById(buildYamlRunbook(content), 'create-namespaces');

    expect(step).toBeDefined();
    expect(step?.commands).toEqual([
      { command: 'kubectl create namespace production --dry-run=client -o yaml | kubectl apply -f -' },
      { command: 'kubectl create namespace staging --dry-run=client -o yaml | kubectl apply -f -' },
    ]);
  });

  it('adds a metrics-server step only when an HPA exists', () => {
    const hpa = buildYamlRunbook('apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: api');
    const step = stepById(hpa, 'metrics-server');
    expect(step).toBeDefined();
    expect(step?.commands[0].command).toContain('metrics-server');
    expect(step?.commands[1].command).toContain('--kubelet-insecure-tls');
    expect(step?.notes?.join(' ')).toContain('--kubelet-insecure-tls');

    const pod = buildYamlRunbook('apiVersion: v1\nkind: Pod\nmetadata:\n  name: web');
    expect(stepById(pod, 'metrics-server')).toBeUndefined();
  });

  it('adds the VPA controller step and metrics-server for a VPA, and verifies/tears it down', () => {
    const content = [
      'apiVersion: autoscaling.k8s.io/v1',
      'kind: VerticalPodAutoscaler',
      'metadata:',
      '  name: web-vpa',
      'spec:',
      '  targetRef:',
      '    apiVersion: apps/v1',
      '    kind: Deployment',
      '    name: web',
    ].join('\n');
    const steps = buildYamlRunbook(content);

    const vpaStep = stepById(steps, 'vpa-controller');
    expect(vpaStep).toBeDefined();
    expect(vpaStep?.stage).toBe('prerequisites');
    const vpaCommands = (vpaStep?.commands || []).map((c) => c.command).join('\n');
    expect(vpaCommands).toContain('git clone');
    expect(vpaCommands).toContain('./hack/vpa-up.sh');
    expect(vpaCommands).toContain('kubectl get crd verticalpodautoscalers.autoscaling.k8s.io');
    expect(vpaCommands).toContain('vpa-recommender');
    expect(vpaStep?.requirements?.join(' ')).toContain('bash');
    expect(vpaStep?.requirements?.join(' ')).toContain('Metrics Server');

    const helmStep = stepById(steps, 'vpa-controller-helm');
    expect(helmStep).toBeDefined();
    expect(helmStep?.alternative).toBe(true);
    expect((helmStep?.commands || []).map((c) => c.command).join('\n')).toContain('fairwinds-stable');

    // Metrics Server is required by VPA too.
    const metrics = stepById(steps, 'metrics-server');
    expect(metrics).toBeDefined();
    expect((metrics?.commands || []).map((c) => c.command).join('\n')).toContain(
      'kubectl get apiservice v1beta1.metrics.k8s.io'
    );

    // Verification mentions the VPA resource type.
    expect(stepById(steps, 'verify-resources')?.commands[0].command).toContain('vpa');

    // Teardown deletes the VPA CRD/RBAC and metrics-server.
    const teardownCommands = (stepById(steps, 'teardown-prerequisites')?.commands || [])
      .map((c) => c.command)
      .join('\n');
    expect(teardownCommands).toContain('vpa-down.sh');
    expect(teardownCommands).toContain('vpa-v1-crd-gen.yaml');
    expect(teardownCommands).toContain('vpa-rbac.yaml');
    expect(teardownCommands).toContain('metrics-server');
  });

  it('warns when a VPA has no target or targets a missing workload', () => {
    const noTarget = stepById(
      buildYamlRunbook(
        'apiVersion: autoscaling.k8s.io/v1\nkind: VerticalPodAutoscaler\nmetadata:\n  name: vpa-no-target'
      ),
      'browser-test-warnings'
    )?.notes?.join(' ') || '';
    expect(noTarget).toContain('VPA vpa-no-target has no target workload configured');

    const missing = stepById(
      buildYamlRunbook(
        [
          'apiVersion: autoscaling.k8s.io/v1',
          'kind: VerticalPodAutoscaler',
          'metadata:',
          '  name: vpa-missing',
          'spec:',
          '  targetRef:',
          '    apiVersion: apps/v1',
          '    kind: Deployment',
          '    name: ghost',
        ].join('\n')
      ),
      'browser-test-warnings'
    )?.notes?.join(' ') || '';
    expect(missing).toContain('VPA vpa-missing targets workload "ghost", but no workload with that name exists');
  });

  it('warns when a VPA targets a kind it cannot update', () => {
    const notes = stepById(
      buildYamlRunbook(
        [
          'apiVersion: apps/v1',
          'kind: Deployment',
          'metadata:',
          '  name: web',
          '---',
          'apiVersion: autoscaling.k8s.io/v1',
          'kind: VerticalPodAutoscaler',
          'metadata:',
          '  name: vpa-bad-kind',
          'spec:',
          '  targetRef:',
          '    apiVersion: v1',
          '    kind: Pod',
          '    name: web',
        ].join('\n')
      ),
      'browser-test-warnings'
    )?.notes?.join(' ') || '';

    expect(notes).toContain('which it cannot update');
  });

  it('warns when an HPA and a VPA target the same workload', () => {
    const docs = [
      {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: { name: 'web' },
        spec: {
          replicas: 1,
          selector: { matchLabels: { app: 'web' } },
          template: {
            metadata: { labels: { app: 'web' } },
            spec: { containers: [{ name: 'web', image: 'nginx:latest', resources: { requests: { cpu: '100m' } } }] },
          },
        },
      },
      {
        apiVersion: 'autoscaling/v2',
        kind: 'HorizontalPodAutoscaler',
        metadata: { name: 'web-hpa' },
        spec: { scaleTargetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: 'web' }, minReplicas: 1, maxReplicas: 3 },
      },
      {
        apiVersion: 'autoscaling.k8s.io/v1',
        kind: 'VerticalPodAutoscaler',
        metadata: { name: 'web-vpa' },
        spec: { targetRef: { apiVersion: 'apps/v1', kind: 'Deployment', name: 'web' }, updatePolicy: { updateMode: 'Off' } },
      },
    ];
    const content = docs.map((doc) => yaml.dump(doc)).join('\n---\n');
    const steps = buildYamlRunbook(content);
    const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';
    expect(notes).toContain('VPA web-vpa and an HPA both target workload "web"');
    expect(stepById(steps, 'metrics-server')?.notes?.join(' ')).toContain('both HPA and VPA');
  });

  it('adds ingress controller steps for each class, defaulting to nginx', () => {
    const content = [
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web',
      'spec:',
      '  ingressClassName: nginx',
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: admin',
      'spec:',
      '  ingressClassName: traefik',
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: default-class',
    ].join('\n');

    const steps = buildYamlRunbook(content);

    expect(stepById(steps, 'ingress-nginx')).toBeDefined();
    expect(stepById(steps, 'ingress-traefik')).toBeDefined();
    expect(stepById(steps, 'ingress-nginx')?.commands[0].command).toContain('ingress-nginx');
    expect(stepById(steps, 'ingress-traefik')?.commands[0].command).toContain('helm repo add traefik');
  });

  it('adds a storage class check for PVCs and StatefulSet volume claim templates', () => {
    const content = [
      'apiVersion: v1',
      'kind: PersistentVolumeClaim',
      'metadata:',
      '  name: data',
      'spec:',
      '  storageClassName: fast-ssd',
      '---',
      'apiVersion: apps/v1',
      'kind: StatefulSet',
      'metadata:',
      '  name: db',
      'spec:',
      '  volumeClaimTemplates:',
      '    - metadata:',
      '        name: data',
      '      spec:',
      '        storageClassName: standard',
    ].join('\n');

    const step = stepById(buildYamlRunbook(content), 'storage-classes');

    expect(step).toBeDefined();
    expect(step?.commands[0].command).toBe('kubectl get storageclass fast-ssd standard');
    expect(step?.notes?.join(' ')).toContain('Docker Desktop only provides the "hostpath" StorageClass by default');
    expect(step?.notes?.join(' ')).toContain('fast-ssd, standard');
  });

  it('confirms immediate binding when manifest uses hostpath StorageClass', () => {
    const content = [
      'apiVersion: v1',
      'kind: PersistentVolumeClaim',
      'metadata:',
      '  name: data',
      'spec:',
      '  storageClassName: hostpath',
    ].join('\n');

    const step = stepById(buildYamlRunbook(content), 'storage-classes');

    expect(step).toBeDefined();
    expect(step?.commands[0].command).toBe('kubectl get storageclass hostpath');
    expect(step?.notes?.join(' ')).toContain('out of the box');
  });

  it('includes namespace and extra resource types in verification commands', () => {
    const content = [
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: api',
      '  namespace: production',
      '---',
      'apiVersion: autoscaling/v2',
      'kind: HorizontalPodAutoscaler',
      'metadata:',
      '  name: api',
      '  namespace: production',
    ].join('\n');

    const step = stepById(buildYamlRunbook(content), 'verify-resources');

    expect(step?.commands).toEqual([
      { command: 'kubectl get all,hpa -n production' },
    ]);
  });

  it('warns explicitly when the canvas lacks cards needed for a browser test', () => {
    const steps = buildYamlRunbook('apiVersion: v1\nkind: Pod\nmetadata:\n  name: web');
    const warning = stepById(steps, 'browser-test-warnings');
    const notes = warning?.notes?.join(' ') || '';

    expect(warning?.tone).toBe('warning');
    expect(notes).toContain('no Service card');
    expect(notes).toContain('no container image');
    expect(stepById(steps, 'port-forward')).toBeUndefined();
  });

  it('warns when a Service selector does not match any workload', () => {
    const content = READY_YAML.replace('  selector:\n    app: web', '  selector:\n    app: other');
    const notes = stepById(buildYamlRunbook(content), 'browser-test-warnings')?.notes?.join(' ') || '';

    expect(notes).toContain('selector does not match any workload');
    expect(notes).toContain('kubectl get endpoints web-svc');
  });

  it('warns when a Service has no selector toggle enabled', () => {
    const content = READY_YAML.replace('  selector:\n    app: web\n', '');
    const notes = stepById(buildYamlRunbook(content), 'browser-test-warnings')?.notes?.join(' ') || '';

    expect(notes).toContain('has no selector');
  });

  it('warns when replicas is zero', () => {
    const content = [
      'apiVersion: apps/v1',
      'kind: Deployment',
      'metadata:',
      '  name: api',
      'spec:',
      '  replicas: 0',
      '  selector:',
      '    matchLabels:',
      '      app: api',
      '  template:',
      '    metadata:',
      '      labels:',
      '        app: api',
      '    spec:',
      '      containers:',
      '        - name: api',
      '          image: nginx:latest',
    ].join('\n');
    const notes = stepById(buildYamlRunbook(content), 'browser-test-warnings')?.notes?.join(' ') || '';

    expect(notes).toContain('replicas: 0');
  });

  it('treats an Ingress-controller Service as valid without offering a 404 localhost URL', () => {
    const content = READY_YAML.replace(
      '  selector:\n    app: web',
      '  selector:\n    app.kubernetes.io/name: ingress-nginx\n    app.kubernetes.io/component: controller'
    );
    const steps = buildYamlRunbook(content);
    const step = stepById(steps, 'port-forward');

    expect(stepById(steps, 'browser-test-warnings')).toBeUndefined();
    expect(step?.notes?.join(' ')).toContain('targets the Ingress controller');
    expect(step?.urls).toEqual([]);
  });

  it('uses the Ingress host URL instead of localhost for Ingress-controller Services', () => {
    const ingressService = READY_YAML.replace(
      '  selector:\n    app: web',
      '  selector:\n    app.kubernetes.io/name: ingress-nginx\n    app.kubernetes.io/component: controller'
    );
    const ingressDoc = [
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web-ingress',
      'spec:',
      '  ingressClassName: nginx',
      '  rules:',
      '    - host: app.example.local',
      '      http:',
      '        paths:',
      '          - path: /',
      '            pathType: Prefix',
      '            backend:',
      '              service:',
      '                name: web-svc',
      '                port:',
      '                  number: 80',
    ].join('\n');

    const step = stepById(buildYamlRunbook(`${ingressService}\n${ingressDoc}`), 'port-forward');

    expect(step?.commands).toEqual([
      { command: 'kubectl port-forward svc/web-svc 80:80' },
    ]);
    expect(step?.urls).toEqual(['http://app.example.local:80/']);
    expect(step?.notes?.join(' ')).toContain('127.0.0.1 app.example.local');
    expect(step?.notes?.join(' ')).toContain('hosts file');
  });

  it('does not require a hosts-file entry for a localhost Ingress host', () => {
    const ingressService = READY_YAML.replace(
      '  selector:\n    app: web',
      '  selector:\n    app.kubernetes.io/name: ingress-nginx\n    app.kubernetes.io/component: controller'
    );
    const ingressDoc = [
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web-ingress',
      'spec:',
      '  ingressClassName: nginx',
      '  rules:',
      '    - host: localhost',
      '      http:',
      '        paths:',
      '          - path: /',
      '            pathType: Prefix',
      '            backend:',
      '              service:',
      '                name: web-svc',
      '                port:',
      '                  number: 80',
    ].join('\n');

    const step = stepById(buildYamlRunbook(`${ingressService}\n${ingressDoc}`), 'port-forward');

    expect(step?.urls).toEqual(['http://localhost:80/']);
    expect(step?.notes?.join(' ')).toContain('the Ingress rule matches without a hosts-file entry');
    expect(step?.notes?.join(' ')).not.toContain('127.0.0.1 localhost');
    expect(step?.description).toContain('the Ingress host resolves locally');
  });

  it('adds DNS and TLS guidance for a cloud-hosted Ingress', () => {
    const ingressService = READY_YAML.replace(
      '  selector:\n    app: web',
      '  selector:\n    app.kubernetes.io/name: ingress-nginx\n    app.kubernetes.io/component: controller'
    );
    const ingressDoc = [
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web-ingress',
      'spec:',
      '  ingressClassName: nginx',
      '  tls:',
      '    - hosts:',
      '        - app.example.com',
      '      secretName: web-tls',
      '  rules:',
      '    - host: app.example.com',
      '      http:',
      '        paths:',
      '          - path: /',
      '            pathType: Prefix',
      '            backend:',
      '              service:',
      '                name: web-svc',
      '                port:',
      '                  number: 80',
    ].join('\n');

    const step = stepById(buildYamlRunbook(`${ingressService}\n${ingressDoc}`), 'port-forward');
    const notes = step?.notes?.join(' ') || '';

    expect(step?.urls).toEqual(['http://app.example.com:80/']);
    expect(notes).toContain('Point DNS for app.example.com');
    expect(notes).toContain('TLS Secret web-tls exists');
    expect(step?.description).toContain('DNS or hosts-file note');
  });

  it('explains when a workload image cannot serve a browser page', () => {
    const content = READY_YAML.replace('nginx:latest', 'golang:1.21-alpine');
    const notes = stepById(buildYamlRunbook(content), 'port-forward')?.notes?.join(' ') || '';

    expect(notes).toContain('golang:1.21-alpine');
    expect(notes).toContain('not an HTTP server');
  });

  it('warns when replicas exceed the safe local capacity', () => {
    const content = [
      'apiVersion: apps/v1',
      'kind: Deployment',
      'metadata:',
      '  name: web',
      'spec:',
      `  replicas: ${getLocalPodCeiling() + 5}`,
      '  selector:',
      '    matchLabels:',
      '      app: web',
      '  template:',
      '    metadata:',
      '      labels:',
      '        app: web',
      '    spec:',
      '      containers:',
      '        - name: web',
      '          image: nginx:latest',
      '---',
      'apiVersion: v1',
      'kind: Service',
      'metadata:',
      '  name: web-svc',
      'spec:',
      '  selector:',
      '    app: web',
      '  ports:',
      '    - port: 80',
    ].join('\n');
    const steps = buildYamlRunbook(content);
    const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';

    expect(notes).toContain('above the safe local ceiling');
    expect(notes).toContain('Reduce replicas');
  });

  it('partitions runbook steps cleanly across the 4 workflow stages (CI/CD pipeline)', () => {
    const steps = buildYamlRunbook(READY_YAML);
    expect(stepById(steps, 'docker-desktop-context')?.stage).toBe('prerequisites');
    expect(stepById(steps, 'save-manifest')?.stage).toBe('manifest');
    expect(stepById(steps, 'apply-manifest')?.stage).toBe('deploy');
    expect(stepById(steps, 'verify-resources')?.stage).toBe('deploy');
    expect(stepById(steps, 'port-forward')?.stage).toBe('deploy');
    expect(stepById(steps, 'cleanup')?.stage).toBe('cleanup');
    expect(stepById(steps, 'teardown-prerequisites')).toBeUndefined();
    expect(stepById(steps, 'cleanup')?.notes?.join(' ')).toContain('Ctrl+C');
  });

  it('generates symmetric teardown steps for Ingress, HPA, custom namespaces, and hosts file', () => {
    const content = [
      READY_YAML.replace('  name: web-svc', '  name: web-svc\n  namespace: production'),
      '---',
      'apiVersion: autoscaling/v2',
      'kind: HorizontalPodAutoscaler',
      'metadata:',
      '  name: web-hpa',
      '  namespace: production',
      '---',
      'apiVersion: networking.k8s.io/v1',
      'kind: Ingress',
      'metadata:',
      '  name: web-ingress',
      '  namespace: production',
      'spec:',
      '  ingressClassName: nginx',
      '  rules:',
      '    - host: demo.example.local',
      '      http:',
      '        paths:',
      '          - path: /',
      '            pathType: Prefix',
      '            backend:',
      '              service:',
      '                name: web-svc',
      '                port:',
      '                  number: 80',
    ].join('\n');

    const steps = buildYamlRunbook(content);
    const teardown = stepById(steps, 'teardown-prerequisites');

    expect(teardown).toBeDefined();
    expect(teardown?.stage).toBe('cleanup');
    expect(teardown?.commands).toEqual([
      { command: 'kubectl delete -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.0/deploy/static/provider/cloud/deploy.yaml' },
      { command: 'kubectl delete -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml' },
      { command: 'kubectl delete namespace production' },
    ]);
    const notes = teardown?.notes?.join(' ') || '';
    expect(notes).toContain('demo.example.local');
    expect(notes).toContain('hosts file');
    expect(notes).toContain('Reset Kubernetes Cluster');
  });

  describe('Pre-flight linter & visual readiness validation', () => {
    it('warns when Ingress has no routing rules defined', () => {
      const content = [
        READY_YAML,
        '---',
        'apiVersion: networking.k8s.io/v1',
        'kind: Ingress',
        'metadata:',
        '  name: empty-ingress',
        'spec:',
        '  rules: []',
      ].join('\n');
      const steps = buildYamlRunbook(content);
      const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notes).toContain('Ingress empty-ingress has no routing rules defined');
    });

    it('warns when Ingress references a non-existent Service', () => {
      const content = [
        READY_YAML,
        '---',
        'apiVersion: networking.k8s.io/v1',
        'kind: Ingress',
        'metadata:',
        '  name: broken-ingress',
        'spec:',
        '  rules:',
        '    - host: app.local',
        '      http:',
        '        paths:',
        '          - path: /',
        '            pathType: Prefix',
        '            backend:',
        '              service:',
        '                name: phantom-service',
        '                port:',
        '                  number: 80',
      ].join('\n');
      const steps = buildYamlRunbook(content);
      const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notes).toContain('references Service "phantom-service", but no Service with that name exists');
    });

    it('warns when Ingress path has no backend Service configured', () => {
      const content = [
        READY_YAML,
        '---',
        'apiVersion: networking.k8s.io/v1',
        'kind: Ingress',
        'metadata:',
        '  name: unlinked-ingress',
        'spec:',
        '  rules:',
        '    - host: app.local',
        '      http:',
        '        paths:',
        '          - path: /',
        '            pathType: Prefix',
      ].join('\n');
      const steps = buildYamlRunbook(content);
      const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notes).toContain('Ingress unlinked-ingress has no backend Service configured');
    });

    it('warns when HPA has no scaleTargetRef or targets a non-existent workload', () => {
      const contentNoRef = [
        READY_YAML,
        '---',
        'apiVersion: autoscaling/v2',
        'kind: HorizontalPodAutoscaler',
        'metadata:',
        '  name: hpa-no-target',
        'spec:',
        '  minReplicas: 1',
        '  maxReplicas: 5',
      ].join('\n');
      const stepsNoRef = buildYamlRunbook(contentNoRef);
      const notesNoRef = stepById(stepsNoRef, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notesNoRef).toContain('HPA hpa-no-target has no scale target workload configured');

      const contentMissingWorkload = [
        READY_YAML,
        '---',
        'apiVersion: autoscaling/v2',
        'kind: HorizontalPodAutoscaler',
        'metadata:',
        '  name: hpa-missing-target',
        'spec:',
        '  scaleTargetRef:',
        '    apiVersion: apps/v1',
        '    kind: Deployment',
        '    name: ghost-deployment',
        '  minReplicas: 1',
        '  maxReplicas: 5',
      ].join('\n');
      const stepsMissing = buildYamlRunbook(contentMissingWorkload);
      const notesMissing = stepById(stepsMissing, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notesMissing).toContain('HPA hpa-missing-target targets workload "ghost-deployment", but no workload with that name exists');
    });

    it('warns when Role has no rules defined', () => {
      const content = [
        READY_YAML,
        '---',
        'apiVersion: rbac.authorization.k8s.io/v1',
        'kind: Role',
        'metadata:',
        '  name: empty-role',
        'rules: []',
      ].join('\n');
      const steps = buildYamlRunbook(content);
      const notes = stepById(steps, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notes).toContain('Role empty-role has no permission rules defined');
    });

    it('warns when RoleBinding has no subjects or points to a non-existent Role', () => {
      const contentNoSubjects = [
        READY_YAML,
        '---',
        'apiVersion: rbac.authorization.k8s.io/v1',
        'kind: Role',
        'metadata:',
        '  name: my-role',
        'rules:',
        '  - apiGroups: [""]',
        '    resources: ["pods"]',
        '    verbs: ["get"]',
        '---',
        'apiVersion: rbac.authorization.k8s.io/v1',
        'kind: RoleBinding',
        'metadata:',
        '  name: unbound-rb',
        'roleRef:',
        '  apiGroup: rbac.authorization.k8s.io',
        '  kind: Role',
        '  name: my-role',
        'subjects: []',
      ].join('\n');
      const stepsNoSub = buildYamlRunbook(contentNoSubjects);
      const notesNoSub = stepById(stepsNoSub, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notesNoSub).toContain('RoleBinding unbound-rb has no subjects assigned');

      const contentMissingRole = [
        READY_YAML,
        '---',
        'apiVersion: rbac.authorization.k8s.io/v1',
        'kind: RoleBinding',
        'metadata:',
        '  name: missing-role-rb',
        'roleRef:',
        '  apiGroup: rbac.authorization.k8s.io',
        '  kind: Role',
        '  name: non-existent-role',
        'subjects:',
        '  - kind: ServiceAccount',
        '    name: app-sa',
      ].join('\n');
      const stepsMissing = buildYamlRunbook(contentMissingRole);
      const notesMissing = stepById(stepsMissing, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(notesMissing).toContain('RoleBinding missing-role-rb references role "non-existent-role", but no matching Role or ClusterRole exists');
    });

    it('covers all branch conditions for workloads, services, HPA, RBAC fallbacks, and port forwards', () => {
      // 1. Service with no ports (triggers warning: Service ... has no port) and unnamed service
      const svcNoPortsYaml = [
        'apiVersion: v1',
        'kind: Service',
        'spec:',
        '  selector:',
        '    app: web',
      ].join('\n');
      const stepsNoPort = buildYamlRunbook(svcNoPortsYaml);
      const warnNoPort = stepById(stepsNoPort, 'browser-test-warnings')?.notes?.join(' ') || '';
      expect(warnNoPort).toContain('Service unnamed-service has no port');

      // 2. Service with non-positive port or non-number port
      const invalidPortDoc = {
        kind: 'Service',
        metadata: { name: 'invalid-svc' },
        spec: {
          selector: { app: 'test' },
          ports: [{ port: 0 }, { port: -1 }],
        },
      };
      const readinessInvalidPort = analyzeLocalTestReadiness([invalidPortDoc]);
      expect(readinessInvalidPort.ports).toEqual([]);

      // 3. Workload without metadata name, container without image or container empty image
      const anonDoc = {
        kind: 'Pod',
        spec: {
          containers: [{ name: 'no-image' }, { image: '' }],
        },
      };
      const readinessAnon = analyzeLocalTestReadiness([anonDoc as any]);
      expect(readinessAnon.warnings.some((w) => w.includes('Pod unnamed-workload has no container image'))).toBe(true);

      // 4. Ingress without metadata name, ingress rule without host, rule without http.paths, path item without path
      const ingressWithFallbacksDoc = {
        kind: 'Ingress',
        spec: {
          rules: [
            {
              // no host -> rule.host is undefined (Line 220: if (!rule.host) return)
              http: { paths: [{ path: '/test' }] },
            },
            {
              host: 'example.com',
              // no http.paths -> fallbacks to [{ path: '/' }]
            },
            {
              host: 'fallback.local',
              http: {
                paths: [
                  {
                    // path omitted -> item.path || '/'
                    backend: { service: { name: 'web-svc' } },
                  },
                ],
              },
            },
          ],
        },
      };
      const readinessIngress = analyzeLocalTestReadiness([ingressWithFallbacksDoc as any]);
      expect(readinessIngress.ingressRoutes).toContainEqual({ host: 'example.com', path: '/' });
      expect(readinessIngress.ingressRoutes).toContainEqual({ host: 'fallback.local', path: '/' });

      // 5. Ingress with rules array containing no paths
      const ingressEmptyPathsDoc = {
        kind: 'Ingress',
        metadata: { name: 'empty-paths' },
        spec: {
          rules: [{ host: 'empty.local', http: {} }],
        },
      };
      const readinessEmptyPaths = analyzeLocalTestReadiness([ingressEmptyPathsDoc as any]);
      expect(readinessEmptyPaths.warnings.some((w) => w.includes('Ingress empty-paths has no backend Service configured'))).toBe(true);

      // 6. HPA targeting existing workload (workloadNames.has(targetName) === true)
      // and HPA with maxReplicas > safeCeiling (with name and unnamed)
      const safeCeiling = getLocalPodCeiling();
      const validHpaDoc = {
        kind: 'HorizontalPodAutoscaler',
        metadata: { name: 'valid-hpa' },
        spec: {
          scaleTargetRef: { kind: 'Deployment', name: 'app-deploy' },
          maxReplicas: safeCeiling + 50,
        },
      };
      const unnamedHpaHighCeiling = {
        kind: 'HorizontalPodAutoscaler',
        spec: {
          scaleTargetRef: { kind: 'Deployment', name: 'app-deploy' },
          maxReplicas: safeCeiling + 100,
        },
      };
      const matchingDeployDoc = {
        kind: 'Deployment',
        metadata: { name: 'app-deploy' },
        spec: {
          replicas: 1,
          template: { spec: { containers: [{ image: 'nginx:latest' }] } },
        },
      };
      const readinessHpa = analyzeLocalTestReadiness([
        matchingDeployDoc as any,
        validHpaDoc as any,
        unnamedHpaHighCeiling as any,
      ]);
      expect(readinessHpa.warnings.some((w) => w.includes('HPA valid-hpa has maxReplicas'))).toBe(true);
      expect(readinessHpa.warnings.some((w) => w.includes('HPA unnamed-hpa has maxReplicas'))).toBe(true);

      // 7. Role without name and without rules property
      const emptyRoleDoc = {
        kind: 'Role',
      };
      const readinessRole = analyzeLocalTestReadiness([emptyRoleDoc as any]);
      expect(readinessRole.warnings.some((w) => w.includes('Role unnamed-role has no permission rules defined'))).toBe(true);

      // 8. RoleBinding without name, subjects property, or roleRef name
      const emptyBindingDoc = {
        kind: 'RoleBinding',
        roleRef: { name: 'non-existent' },
      };
      const readinessBinding = analyzeLocalTestReadiness([emptyBindingDoc as any]);
      expect(readinessBinding.warnings.some((w) => w.includes('RoleBinding unnamed-binding has no subjects assigned'))).toBe(true);
      expect(readinessBinding.warnings.some((w) => w.includes('references role "non-existent"'))).toBe(true);

      // 9. LoadBalancer with port !== 80 where target.localPort === port
      const lbPort3000Doc = {
        kind: 'Service',
        metadata: { name: 'lb-3000' },
        spec: {
          type: 'LoadBalancer',
          selector: { app: 'web' },
          ports: [{ port: 3000 }],
        },
      };
      const matchingPod = {
        kind: 'Pod',
        metadata: { name: 'web-pod', labels: { app: 'web' } },
        spec: { containers: [{ image: 'nginx:latest' }] },
      };
      const stepsLb = buildYamlRunbook(
        [yaml.dump(matchingPod), yaml.dump(lbPort3000Doc)].join('\n---\n')
      );
      const portForwardStep = stepById(stepsLb, 'port-forward');
      expect(portForwardStep?.urls).toContain('http://localhost:3000');

      // 10. Multiple services or nonHttp images triggering deduplication in notes and urls
      const dupImageDoc1 = {
        kind: 'Pod',
        metadata: { name: 'db-1', labels: { app: 'db' } },
        spec: { containers: [{ image: 'redis:latest' }] },
      };
      const dupImageDoc2 = {
        kind: 'Pod',
        metadata: { name: 'db-2', labels: { app: 'db' } },
        spec: { containers: [{ image: 'redis:latest' }] },
      };
      const svc1 = {
        kind: 'Service',
        metadata: { name: 'db-svc-1' },
        spec: {
          type: 'LoadBalancer',
          selector: { app: 'db' },
          ports: [{ port: 6379 }],
        },
      };
      const svc2 = {
        kind: 'Service',
        metadata: { name: 'db-svc-2' },
        spec: {
          type: 'LoadBalancer',
          selector: { app: 'db' },
          ports: [{ port: 6379 }],
        },
      };
      const stepsDup = buildYamlRunbook(
        [
          yaml.dump(dupImageDoc1),
          yaml.dump(dupImageDoc2),
          yaml.dump(svc1),
          yaml.dump(svc2),
        ].join('\n---\n')
      );
      const pfDup = stepById(stepsDup, 'port-forward');
      expect(pfDup).toBeDefined();
    });

    it('covers PersistentVolumeClaim verification step and doc without kind', () => {
      const pvcContent = [
        READY_YAML,
        '---',
        'apiVersion: v1',
        'kind: PersistentVolumeClaim',
        'metadata:',
        '  name: my-claim',
        'spec:',
        '  storageClassName: hostpath',
      ].join('\n');
      const steps = buildYamlRunbook(pvcContent);
      const verifyCmd = stepById(steps, 'verify-resources')?.commands[0].command;
      expect(verifyCmd).toContain('pvc');
    });

    it('covers doc without kind, image with empty base, and duplicate NodePort notes', () => {
      // Doc without kind covers lines 472 and 498
      const docWithoutKind = [
        'metadata:',
        '  name: just-metadata',
        '---',
        'apiVersion: v1',
        'kind: Pod',
        'metadata:',
        '  name: edge-case-pod',
        '  labels:',
        '    app: web',
        'spec:',
        '  containers:',
        '    - name: empty-base',
        '      image: ":latest"', // line 208 empty base
        '---',
        'apiVersion: v1',
        'kind: Service',
        'metadata:',
        '  name: multi-np-svc',
        'spec:',
        '  type: NodePort',
        '  selector:',
        '    app: web',
        '  ports:',
        '    - port: 8080',
        '    - port: 8081', // triggers duplicate note on line 782
      ].join('\n');

      const steps = buildYamlRunbook(docWithoutKind);
      const pfStep = stepById(steps, 'port-forward');
      expect(pfStep).toBeDefined();
    });

    it('filters runbook steps by stage with getStepsByStage covering all branches', () => {
      const mockSteps: YamlRunbookStep[] = [
        { id: '1', title: 'Pre', description: '', commands: [], stage: 'prerequisites' },
        { id: '2', title: 'Man', description: '', commands: [], stage: 'manifest' },
        { id: '3', title: 'Dep', description: '', commands: [], stage: 'deploy' },
        { id: '4', title: 'Loc', description: '', commands: [], stage: 'localhost' },
        { id: '5', title: 'Cln', description: '', commands: [], stage: 'cleanup' },
      ];

      expect(getStepsByStage(mockSteps, 'prerequisites')).toHaveLength(1);
      expect(getStepsByStage(mockSteps, 'manifest')).toHaveLength(1);
      expect(getStepsByStage(mockSteps, 'deploy')).toHaveLength(2); // deploy + localhost
      expect(getStepsByStage(mockSteps, 'localhost')).toHaveLength(2); // deploy + localhost
      expect(getStepsByStage(mockSteps, 'cleanup')).toHaveLength(1);
    });
  });

  it('collects and sorts non-HTTP images for local test readiness', () => {
    const docs = [
      yaml.load(
        [
        'apiVersion: apps/v1',
        'kind: Deployment',
        'metadata:',
        '  name: db',
        'spec:',
        '  template:',
        '    spec:',
        '      containers:',
        '        - name: redis',
        '          image: redis:7',
        '        - name: postgres',
        '          image: postgres:16',
        ].join('\n')
      ) as any,
    ];

    const readiness = analyzeLocalTestReadiness(docs);

    expect(readiness.nonHttpImages).toEqual(['postgres:16', 'redis:7']);
  });

  it('falls back to unnamed defaults for missing workload kind and VPA name', () => {
    WORKLOAD_KINDS.add('');
    try {
      const readiness = analyzeLocalTestReadiness([
        { spec: { containers: [] } } as any,
        { kind: 'VerticalPodAutoscaler' } as any,
      ]);
      expect(readiness.warnings).toContainEqual(
        'Workload unnamed-workload has no container image. Set the image on that card, otherwise the pod cannot start and there is nothing to open in the browser.'
      );
      expect(readiness.warnings).toContainEqual(
        'VPA unnamed-vpa has no target workload configured. Connect the VPA card to a Deployment or StatefulSet card.'
      );
    } finally {
      WORKLOAD_KINDS.delete('');
    }
  });
});
