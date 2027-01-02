import { describe, it, expect } from 'vitest';
import { resolveIngressLocalAccess } from '@/features/config/localAccess';

const ingress = (overrides: Record<string, unknown> = {}) => ({
  id: 'ing-1',
  type: 'Ingress',
  data: { label: 'web-ingress', ingressHost: 'localhost', ingressPath: '/api', ...overrides },
});

const nodePortService = (overrides: Record<string, unknown> = {}) => ({
  id: 'svc-controller',
  type: 'Service',
  data: { label: 'ingress-nginx', serviceType: 'NodePort', nodePort: 30080, port: 80, ...overrides },
});

describe('resolveIngressLocalAccess', () => {
  it('defaults to localhost and normalizes the path when no controller exists', () => {
    const access = resolveIngressLocalAccess({ ...ingress(), data: { ingressPath: 'api' } });

    expect(access.host).toBe('localhost');
    expect(access.path).toBe('/api');
    expect(access.url).toBe('http://localhost/api');
    expect(access.hasController).toBe(false);
    expect(access.controllerPort).toBeUndefined();
  });

  it('normalizes localhost variants but keeps custom hosts for the Host header', () => {
    expect(resolveIngressLocalAccess(ingress({ ingressHost: ' APP.LOCALHOST ' })).host).toBe('localhost');
    expect(resolveIngressLocalAccess(ingress({ ingressHost: 'APP.EXAMPLE.COM' })).host).toBe(
      'app.example.com'
    );
  });

  it('uses the nodePort of a connected controller Service in the access URL', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService()],
      [{ source: 'ing-1', target: 'svc-controller' }]
    );

    expect(access.hasController).toBe(true);
    expect(access.controllerServiceName).toBe('ingress-nginx');
    expect(access.controllerPort).toBe(30080);
    expect(access.url).toBe('http://localhost:30080/api');
  });

  it('uses the service port for a connected LoadBalancer controller', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ serviceType: 'LoadBalancer', port: 8080, nodePort: undefined })],
      [{ source: 'svc-controller', target: 'ing-1' }]
    );

    expect(access.controllerPort).toBe(8080);
    expect(access.url).toBe('http://localhost:8080/api');
  });

  it('finds a controller through ingressTargets without a canvas edge', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ ingressTargets: ['web-ingress'] })],
      []
    );

    expect(access.hasController).toBe(true);
    expect(access.controllerPort).toBe(30080);
  });

  it('finds a controller through a selector matching the ingress id', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ selector: 'ing-1', ingressTargets: undefined })],
      []
    );

    expect(access.hasController).toBe(true);
  });

  it('keeps the controller but omits the port when nodePort is invalid', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ nodePort: 1234 })],
      [{ source: 'ing-1', target: 'svc-controller' }]
    );

    expect(access.hasController).toBe(true);
    expect(access.controllerPort).toBeUndefined();
    expect(access.url).toBe('http://localhost/api');
  });

  it('ignores ClusterIP Services as Ingress controllers', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ serviceType: 'ClusterIP' })],
      [{ source: 'ing-1', target: 'svc-controller' }]
    );

    expect(access.hasController).toBe(false);
    expect(access.url).toBe('http://localhost/api');
  });

  it('uses an HTTPS URL and keeps the public host in cloud mode with TLS', () => {
    const access = resolveIngressLocalAccess(
      ingress({ ingressHost: 'Shop.Example.COM', ingressTlsSecretName: 'shop-tls' }),
      [],
      [],
      'cloud'
    );

    expect(access.environment).toBe('cloud');
    expect(access.host).toBe('shop.example.com');
    expect(access.usesTls).toBe(true);
    expect(access.url).toBe('https://shop.example.com/api');
  });

  it('uses HTTP in cloud mode until a TLS Secret is configured', () => {
    const access = resolveIngressLocalAccess(ingress({ ingressHost: 'Shop.Example.COM' }), [], [], 'cloud');

    expect(access.usesTls).toBe(false);
    expect(access.url).toBe('http://shop.example.com/api');
  });

  it('uses the cloud default host when ingressHost is empty in cloud mode', () => {
    const access = resolveIngressLocalAccess(
      ingress({ ingressHost: '', ingressPath: '/api' }),
      [],
      [],
      'cloud'
    );

    expect(access.host).toBe('app.example.com');
    expect(access.url).toBe('http://app.example.com/api');
  });

  it('does not force localhost normalization in cloud mode', () => {
    const access = resolveIngressLocalAccess(
      ingress({ ingressHost: ' APP.LOCALHOST ', ingressTlsSecretName: 'app-tls' }),
      [],
      [],
      'cloud'
    );

    expect(access.host).toBe('app.localhost');
    expect(access.url).toBe('https://app.localhost/api');
  });

  it('uses HTTP when the TLS Secret is excluded from YAML in cloud mode', () => {
    const access = resolveIngressLocalAccess(
      ingress({
        ingressHost: 'shop.example.com',
        ingressTlsSecretName: 'shop-tls',
        yamlSettings: { tls: false },
      }),
      [],
      [],
      'cloud'
    );

    expect(access.usesTls).toBe(false);
    expect(access.url).toBe('http://shop.example.com/api');
  });

  it('defaults to localhost HTTP even when a TLS Secret exists', () => {
    const access = resolveIngressLocalAccess(
      ingress({ ingressTlsSecretName: 'shop-tls' }),
      [],
      []
    );

    expect(access.environment).toBe('local');
    expect(access.host).toBe('localhost');
    expect(access.usesTls).toBe(false);
    expect(access.url).toBe('http://localhost/api');
  });

  it('ignores non-Service nodes and Services without an explicit type', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [
        { id: 'pod-1', type: 'Pod', data: {} },
        { id: 'svc-untyped', type: 'Service', data: { label: 'untyped' } },
      ],
      []
    );

    expect(access.hasController).toBe(false);
    expect(access.controllerServiceName).toBeUndefined();
  });

  it('uses port 80 for a LoadBalancer controller without a valid port', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ serviceType: 'LoadBalancer', port: undefined })],
      [{ source: 'ing-1', target: 'svc-controller' }]
    );

    expect(access.controllerPort).toBe(80);
    expect(access.url).toBe('http://localhost:80/api');
  });

  it('falls back to the Service id when the controller has no label', () => {
    const access = resolveIngressLocalAccess(
      ingress(),
      [nodePortService({ label: undefined })],
      [{ source: 'ing-1', target: 'svc-controller' }]
    );

    expect(access.controllerServiceName).toBe('svc-controller');
  });

  it('tolerates an Ingress node without an id', () => {
    const access = resolveIngressLocalAccess({ type: 'Ingress', data: { ingressPath: '/health' } });

    expect(access.url).toBe('http://localhost/health');
  });
});
