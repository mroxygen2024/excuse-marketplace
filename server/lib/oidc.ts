import * as client from 'openid-client';
import type { Config } from '../config.js';

export interface OAuthChecks {
  state: string;
  nonce: string;
  codeVerifier: string;
}
export interface Identity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}
export interface OidcProvider {
  begin(): Promise<{ url: string; checks: OAuthChecks }>;
  complete(query: string, checks: OAuthChecks): Promise<Identity>;
}

export function googleProvider(config: Config, customFetch?: client.CustomFetch): OidcProvider | null {
  const { clientId, clientSecret, redirectUri } = config.google;
  if (!clientId || !clientSecret || !redirectUri) return null;

  let cached: Promise<client.Configuration> | undefined;
  const discover = () => {
    cached ??= client
      .discovery(new URL('https://accounts.google.com'), clientId, clientSecret, undefined, {
        ...(customFetch ? { [client.customFetch]: customFetch } : {}),
      })
      .then((c) => {
        // Also verify the ID token signature against Google's published keys.
        client.enableNonRepudiationChecks(c);
        return c;
      })
      .catch((err) => {
        cached = undefined;
        throw err;
      });
    return cached;
  };

  return {
    async begin() {
      const c = await discover();
      const checks = {
        state: client.randomState(),
        nonce: client.randomNonce(),
        codeVerifier: client.randomPKCECodeVerifier(),
      };
      const url = client.buildAuthorizationUrl(c, {
        redirect_uri: redirectUri,
        scope: 'openid email profile',
        state: checks.state,
        nonce: checks.nonce,
        code_challenge: await client.calculatePKCECodeChallenge(checks.codeVerifier),
        code_challenge_method: 'S256',
      });
      return { url: url.href, checks };
    },
    async complete(query, checks) {
      const c = await discover();
      // Built from the configured redirect URI, never from the Host header.
      const current = new URL(redirectUri);
      current.search = query;
      const tokens = await client.authorizationCodeGrant(c, current, {
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        pkceCodeVerifier: checks.codeVerifier,
        idTokenExpected: true,
      });
      const claims = tokens.claims()!;
      return {
        sub: claims.sub,
        email: String(claims.email ?? ''),
        emailVerified: claims.email_verified === true,
        name: String(claims.name ?? 'Someone'),
        picture: typeof claims.picture === 'string' ? claims.picture : null,
      };
    },
  };
}
