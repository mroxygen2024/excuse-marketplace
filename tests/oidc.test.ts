import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { describe, expect, it } from 'vitest';
import { googleProvider } from '../server/lib/oidc.js';
import { config } from './helpers.js';

const conf = {
  ...config,
  google: { clientId: 'client-1', clientSecret: 'secret-1', redirectUri: 'http://localhost:5173/api/auth/google/callback' },
};
const ISS = 'https://accounts.google.com';

/** Runs the real openid-client code against an in-memory issuer. */
async function run(tamper: { iss?: string; aud?: string; nonce?: string; expired?: boolean; wrongKey?: boolean } = {}) {
  const good = await generateKeyPair('RS256');
  const bad = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(good.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  let nonce = '';
  const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  const provider = googleProvider(conf, async (url) => {
    if (url.includes('.well-known')) {
      return json({
        issuer: ISS,
        authorization_endpoint: `${ISS}/o/oauth2/v2/auth`,
        token_endpoint: 'https://oauth2.googleapis.com/token',
        jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
        response_types_supported: ['code'],
        id_token_signing_alg_values_supported: ['RS256'],
      });
    }
    if (url.includes('certs')) return json({ keys: [jwk] });
    const now = Math.floor(Date.now() / 1000);
    const idToken = await new SignJWT({ nonce: tamper.nonce ?? nonce, email: 'a@example.com', email_verified: true, name: 'A' })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(tamper.iss ?? ISS)
      .setAudience(tamper.aud ?? 'client-1')
      .setSubject('abc')
      .setIssuedAt(tamper.expired ? now - 7200 : now)
      .setExpirationTime(tamper.expired ? now - 3600 : now + 300)
      .sign((tamper.wrongKey ? bad : good).privateKey);
    return json({ access_token: 'x', token_type: 'bearer', id_token: idToken });
  })!;
  const { url, checks } = await provider.begin();
  const params = new URL(url).searchParams;
  expect(params.get('code_challenge_method')).toBe('S256');
  expect(params.get('state')).toBe(checks.state);
  nonce = checks.nonce;
  return provider.complete(`?code=c&state=${checks.state}`, checks);
}

describe('Google OIDC validation', () => {
  it('accepts a correctly signed ID token', async () => {
    await expect(run()).resolves.toMatchObject({ sub: 'abc', emailVerified: true });
  });
  it.each([
    ['issuer', { iss: 'https://evil.example' }],
    ['audience', { aud: 'another-client' }],
    ['nonce', { nonce: 'replayed' }],
    ['expiry', { expired: true }],
    ['signature', { wrongKey: true }],
  ])('rejects a bad %s', async (_name, tamper) => {
    await expect(run(tamper)).rejects.toThrow();
  });
});
