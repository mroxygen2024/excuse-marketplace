import type { CategoryKey } from '../../shared';

export interface Excuse {
  id: string;
  title: string;
  description: string;
  category: CategoryKey;
  createdAt: string;
  votes: number;
  voted: boolean;
  saved: boolean;
}
export interface User { id: string; role: 'USER' | 'ADMIN'; displayName: string }
export interface Me { user: User | null; accessExpiresAt: number | null; canRefresh: boolean; authConfigured: boolean }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

async function raw<T>(path: string, method = 'GET', body?: unknown): Promise<{ data: T; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    // Fetched on demand and kept in memory only; nothing goes into localStorage.
    const res = await fetch('/api/auth/csrf');
    if (res.ok) headers['X-CSRF-Token'] = (await res.json()).data.csrfToken;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    const e = json?.error;
    throw new ApiError(res.status, e?.code ?? 'NETWORK', e?.message ?? 'Could not reach the server', e?.details);
  }
  return { data: json.data as T, headers: res.headers };
}

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time, across tabs too: replaying a rotated token revokes the session. */
export function refreshSession(): Promise<boolean> {
  const run = async () => {
    const { data: me } = await raw<Me>('/auth/me');
    if (me.user && me.accessExpiresAt! - Date.now() > 120_000) return true; // another tab already did it
    if (!me.user && !me.canRefresh) return false;
    await raw('/auth/refresh', 'POST');
    return true;
  };
  const locked = async (): Promise<boolean> => (navigator.locks ? await navigator.locks.request('em-refresh', run) : await run());
  refreshing ??= locked()
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T>(path: string, method = 'GET', body?: unknown) {
  try {
    return await raw<T>(path, method, body);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && (await refreshSession())) return raw<T>(path, method, body);
    throw err;
  }
}
