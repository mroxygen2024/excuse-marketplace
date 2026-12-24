import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  APP_ORIGIN: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z.string().default(''),
  ADMIN_EMAILS: z.string().default(''),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().positive().default(7),
  PROXY_SECRET: z.string().default(''),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = schema.parse(env);
  const origins = e.APP_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean).map((o) => {
    if (!URL.canParse(o) || o.includes('*')) throw new Error('APP_ORIGIN must list explicit origins such as https://example.com');
    return new URL(o).origin; // tolerates a trailing slash
  });
  return {
    env: e.NODE_ENV,
    isProd: e.NODE_ENV === 'production',
    port: e.PORT,
    origins,
    databaseUrl: e.DATABASE_URL,
    redisUrl: e.REDIS_URL,
    accessSecret: new TextEncoder().encode(e.ACCESS_TOKEN_SECRET),
    csrfSecret: e.CSRF_SECRET,
    google: {
      clientId: e.GOOGLE_CLIENT_ID,
      clientSecret: e.GOOGLE_CLIENT_SECRET,
      redirectUri: e.GOOGLE_REDIRECT_URI || `${origins[0]}/api/auth/google/callback`,
    },
    adminEmails: e.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    accessTtl: e.ACCESS_TOKEN_TTL_SECONDS,
    refreshTtlMs: e.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    proxySecret: e.PROXY_SECRET,
    trustProxy: e.TRUST_PROXY,
  };
}
export type Config = ReturnType<typeof loadConfig>;
