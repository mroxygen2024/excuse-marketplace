import type { CookieOptions, Request, Response } from 'express';
import type { Config } from '../config.js';

export function createCookies(config: Config) {
  const base: CookieOptions = { httpOnly: true, secure: config.isProd, sameSite: 'lax' };
  // Browser-enforced prefixes need Secure, so they only apply in production.
  const names = {
    access: config.isProd ? '__Host-em_at' : 'em_at',
    session: config.isProd ? '__Host-em_sid' : 'em_sid',
    refresh: config.isProd ? '__Secure-em_rt' : 'em_rt',
    oauth: config.isProd ? '__Secure-em_oauth' : 'em_oauth',
  };
  const authPath = '/api/auth';
  return {
    names,
    read: (req: Request, key: keyof typeof names): string | undefined => {
      const v: unknown = req.cookies?.[names[key]];
      return typeof v === 'string' ? v : undefined;
    },
    setSession(res: Response, s: { access: string; refresh: string; familyId: string }) {
      res.cookie(names.access, s.access, { ...base, path: '/', maxAge: config.accessTtl * 1000 });
      res.cookie(names.session, s.familyId, { ...base, path: '/', maxAge: config.refreshTtlMs });
      res.cookie(names.refresh, s.refresh, { ...base, path: authPath, maxAge: config.refreshTtlMs });
    },
    clearSession(res: Response) {
      res.clearCookie(names.access, { ...base, path: '/' });
      res.clearCookie(names.session, { ...base, path: '/' });
      res.clearCookie(names.refresh, { ...base, path: authPath });
    },
    setOauth(res: Response, value: string) {
      res.cookie(names.oauth, value, { ...base, path: authPath, maxAge: 600_000 });
    },
    clearOauth(res: Response) {
      res.clearCookie(names.oauth, { ...base, path: authPath });
    },
  };
}
export type Cookies = ReturnType<typeof createCookies>;
