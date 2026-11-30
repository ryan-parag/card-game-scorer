import { createPrivateKey, sign } from 'node:crypto';
import http2 from 'node:http2';

// Minimal APNs client for Live Activity pushes (token-based auth, HTTP/2).
//
// Env:
//   APNS_KEY_ID       10-char Key ID of the .p8 key (Apple Developer → Keys)
//   APNS_TEAM_ID      10-char Team ID
//   APNS_PRIVATE_KEY  contents of the .p8 file (newlines may be literal "\n")
//   APNS_BUNDLE_ID    iOS app bundle id (com.ryanparag.scorekeeper)

export type ApnsEnvironment = 'production' | 'sandbox';

const HOSTS: Record<ApnsEnvironment, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};

// Env values pasted into dashboards often pick up stray whitespace, newlines
// or wrapping quotes; any of those in the Key ID / Team ID makes Apple reject
// every request with 403 InvalidProviderToken.
const readEnv = (name: string) =>
  (process.env[name] ?? '').trim().replace(/^["']+|["']+$/g, '').trim();

// Accepts the .p8 contents with real newlines, literal "\n"s, or squashed
// onto one line (as some dashboards do), and rebuilds valid PEM.
function privateKeyPem(): string {
  const raw = readEnv('APNS_PRIVATE_KEY').replace(/\\n/g, '\n');
  const body = raw
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const lines = body.match(/.{1,64}/g) ?? [];
  return ['-----BEGIN PRIVATE KEY-----', ...lines, '-----END PRIVATE KEY-----'].join('\n');
}

export const apnsConfigured = () =>
  !!(readEnv('APNS_KEY_ID') && readEnv('APNS_TEAM_ID') && readEnv('APNS_PRIVATE_KEY') && readEnv('APNS_BUNDLE_ID'));

// Secret-free sanity checks, logged when Apple rejects our provider token.
export function apnsConfigDiagnostics() {
  let privateKey = 'ok';
  try {
    const key = createPrivateKey(privateKeyPem());
    const curve = key.asymmetricKeyDetails?.namedCurve;
    if (key.asymmetricKeyType !== 'ec' || curve !== 'prime256v1') {
      privateKey = `unexpected key type ${key.asymmetricKeyType} ${curve ?? ''}`.trim();
    }
  } catch (error) {
    privateKey = `does not parse: ${(error as Error).message}`;
  }
  const tenChars = (v: string) => /^[A-Z0-9]{10}$/.test(v);
  return {
    keyIdLooksValid: tenChars(readEnv('APNS_KEY_ID')),
    keyIdLength: readEnv('APNS_KEY_ID').length,
    teamIdLooksValid: tenChars(readEnv('APNS_TEAM_ID')),
    teamIdLength: readEnv('APNS_TEAM_ID').length,
    keyIdDiffersFromTeamId: readEnv('APNS_KEY_ID') !== readEnv('APNS_TEAM_ID'),
    privateKey,
    bundleId: readEnv('APNS_BUNDLE_ID'),
  };
}

/** Drop the cached provider token (e.g. after Apple rejected it). */
export function resetProviderToken() {
  cachedJwt = null;
}

const base64url = (input: Buffer | string) =>
  Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

// APNs provider tokens are valid for an hour and must not be refreshed more
// than every 20 minutes, so reuse one across warm invocations.
let cachedJwt: { token: string; issuedAt: number } | null = null;

export function providerToken(): string {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && now - cachedJwt.issuedAt < 50 * 60) return cachedJwt.token;

  const header = base64url(JSON.stringify({ alg: 'ES256', kid: readEnv('APNS_KEY_ID') }));
  const claims = base64url(JSON.stringify({ iss: readEnv('APNS_TEAM_ID'), iat: now }));
  const key = createPrivateKey(privateKeyPem());
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  const token = `${header}.${claims}.${base64url(signature)}`;
  cachedJwt = { token, issuedAt: now };
  return token;
}

export interface ApnsResult {
  status: number;
  // APNs error reason, e.g. "BadDeviceToken", "Unregistered".
  reason?: string;
}

// One HTTP/2 session per environment per invocation; call closeSessions()
// when done so the function can exit.
const sessions = new Map<ApnsEnvironment, http2.ClientHttp2Session>();

function session(env: ApnsEnvironment): http2.ClientHttp2Session {
  const existing = sessions.get(env);
  if (existing && !existing.closed && !existing.destroyed) return existing;
  const created = http2.connect(HOSTS[env]);
  created.on('error', () => sessions.delete(env));
  sessions.set(env, created);
  return created;
}

export function closeSessions() {
  for (const s of sessions.values()) s.close();
  sessions.clear();
}

export function sendLiveActivityPush(
  env: ApnsEnvironment,
  deviceToken: string,
  payload: unknown,
  priority: 5 | 10,
): Promise<ApnsResult> {
  return new Promise(resolve => {
    let req: http2.ClientHttp2Stream;
    try {
      req = session(env).request({
        ':method': 'POST',
        ':path': `/3/device/${deviceToken}`,
        authorization: `bearer ${providerToken()}`,
        'apns-topic': `${readEnv('APNS_BUNDLE_ID')}.push-type.liveactivity`,
        'apns-push-type': 'liveactivity',
        'apns-priority': String(priority),
        'content-type': 'application/json',
      });
    } catch (error) {
      resolve({ status: 0, reason: String(error) });
      return;
    }

    let status = 0;
    let body = '';
    req.setEncoding('utf8');
    req.on('response', headers => {
      status = Number(headers[':status'] ?? 0);
    });
    req.on('data', chunk => {
      body += chunk;
    });
    req.on('end', () => {
      let reason: string | undefined;
      try {
        reason = body ? (JSON.parse(body) as { reason?: string }).reason : undefined;
      } catch {
        reason = body || undefined;
      }
      resolve({ status, reason });
    });
    req.on('error', error => resolve({ status: 0, reason: String(error) }));
    req.setTimeout(10_000, () => {
      req.close();
      resolve({ status: 0, reason: 'timeout' });
    });
    req.end(JSON.stringify(payload));
  });
}
