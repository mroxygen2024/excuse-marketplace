import { afterEach, expect, it, vi } from 'vitest';
import middleware from '../middleware.js';

afterEach(() => { vi.unstubAllEnvs(); });
const url = 'https://app.example/api/auth/google/callback?code=a%2Fb&state=s';

it('forwards path and query to the backend and overwrites proxy headers', () => {
  vi.stubEnv('BACKEND_URL', 'https://api.example');
  vi.stubEnv('PROXY_SECRET', 'shared');
  const res = middleware(new Request(url, { headers: { 'x-real-ip': '203.0.113.9', 'x-client-ip': 'forged', 'x-proxy-secret': 'forged' } }));
  expect(res.headers.get('x-middleware-rewrite')).toBe('https://api.example/api/auth/google/callback?code=a%2Fb&state=s');
  expect(res.headers.get('x-middleware-request-x-client-ip')).toBe('203.0.113.9');
  expect(res.headers.get('x-middleware-request-x-proxy-secret')).toBe('shared');
});

it('fails clearly without BACKEND_URL', () => {
  vi.stubEnv('BACKEND_URL', '');
  expect(middleware(new Request(url)).status).toBe(500);
});
