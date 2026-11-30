import { ApiRequest, ApiResponse } from '../_lib/http.js';

// Registers a Live Activity's update token straight from the iOS app's native
// code — no Supabase session needed.
//
// Why: when dispatch.ts starts an activity on someone's phone (push-to-start),
// iOS wakes the app in the background just long enough to hand over that
// activity's update token. The Flutter side (and its signed-in Supabase
// client) isn't running then, so native code posts the token here instead.
//
// Auth: the request carries the device's random device key (stored on the
// phone; linked to the signed-in account in live_activity_devices by the app)
// and/or its push-to-start token (live_activity_start_tokens). Only that
// device knows either. That identifies the account; we then check the account
// can see the game before saving the update token.

const supabaseUrl = () => process.env.VITE_SUPABASE_URL;
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY;

async function rest(method: string, path: string, body?: unknown, prefer = 'return=minimal'): Promise<Response> {
  const key = serviceKey()!;
  return fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function restJson<T>(path: string): Promise<T | null> {
  const res = await rest('GET', path);
  return res.ok ? ((await res.json()) as T) : null;
}

const isHexToken = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32,400}$/i.test(v);
const isDeviceKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32,64}$/i.test(v);

async function accountFor(deviceKey: unknown, startToken: unknown): Promise<string | null> {
  if (isDeviceKey(deviceKey)) {
    const rows = await restJson<{ user_id: string }[]>(
      `live_activity_devices?device_key=eq.${deviceKey}&select=user_id`,
    );
    if (rows?.[0]?.user_id) return rows[0].user_id;
  }
  if (isHexToken(startToken)) {
    const rows = await restJson<{ user_id: string }[]>(
      `live_activity_start_tokens?push_token=eq.${startToken}&select=user_id`,
    );
    if (rows?.[0]?.user_id) return rows[0].user_id;
  }
  return null;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!supabaseUrl() || !serviceKey()) return res.status(500).json({ error: 'Not configured' });

  let body: Record<string, unknown>;
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as Record<string, unknown>;
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  const { deviceKey, startToken, token, gameId } = body ?? {};
  const environment = body?.environment === 'sandbox' ? 'sandbox' : 'production';
  if (
    (!isDeviceKey(deviceKey) && !isHexToken(startToken)) ||
    !isHexToken(token) ||
    typeof gameId !== 'string' ||
    gameId.length > 100
  ) {
    return res.status(400).json({ error: 'Expected deviceKey (or startToken), token and gameId' });
  }

  // Which account does this device belong to?
  const userId = await accountFor(deviceKey, startToken);
  if (!userId) {
    console.warn('live-activity register unknown-device', JSON.stringify({ game: gameId, hasDeviceKey: isDeviceKey(deviceKey), hasStartToken: isHexToken(startToken) }));
    return res.status(404).json({ error: 'Unknown device' });
  }

  // Same visibility rule as the app: league games are members-only.
  const games = await restJson<{ id: string; league_id: string | null }[]>(
    `games?id=eq.${encodeURIComponent(gameId)}&select=id,league_id`,
  );
  const game = games?.[0];
  if (!game) return res.status(404).json({ error: 'Unknown game' });
  if (game.league_id) {
    const membership = await restJson<{ user_id: string }[]>(
      `league_members?league_id=eq.${game.league_id}&user_id=eq.${userId}&select=user_id`,
    );
    if (!membership?.length) return res.status(403).json({ error: 'Not a league member' });
  }

  const saved = await rest(
    'POST',
    'live_activity_tokens?on_conflict=push_token',
    {
      user_id: userId,
      game_id: gameId,
      push_token: token,
      environment,
      updated_at: new Date().toISOString(),
    },
    'resolution=merge-duplicates,return=minimal',
  );
  if (!saved.ok) return res.status(500).json({ error: `save ${saved.status}` });

  console.log('live-activity register', JSON.stringify({ game: gameId, environment }));
  return res.status(200).json({ ok: true });
}
