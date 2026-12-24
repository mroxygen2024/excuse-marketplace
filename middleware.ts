import { rewrite } from '@vercel/functions';

export const config = { matcher: '/api/:path*' };

/**
 * Vercel only. Forwards /api to the backend, so the browser sees one origin and
 * the session cookies stay first-party.
 */
export default function middleware(request: Request): Response {
  const backend = process.env.BACKEND_URL;
  if (!backend) {
    return Response.json({ error: { code: 'BACKEND_URL_MISSING', message: 'The API address is not configured' } }, { status: 500 });
  }
  const { pathname, search } = new URL(request.url);
  const headers = new Headers(request.headers);
  // Always overwritten, so a visitor cannot supply either value.
  headers.set('x-client-ip', request.headers.get('x-real-ip') ?? '');
  headers.set('x-proxy-secret', process.env.PROXY_SECRET ?? '');
  return rewrite(new URL(pathname + search, backend), { request: { headers } });
}
