// @ts-nocheck — plain JS kept in a .ts file so it runs unchanged on Supabase Edge Functions
// Orbit — saves a device's push subscription and reminder settings.
// Deploy with "Verify JWT" turned OFF: the browser calls it directly. It stores no task text,
// only the push address, the chosen times, the time zone and the number of unfinished tasks.
import postgres from 'npm:postgres@3.4.5';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};
const json = (body, status = 200) => Response.json(body, { status, headers: CORS });

const B64U = /^[A-Za-z0-9_-]+$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function validTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: 'invalid json' }, 400); }

  const sub = body?.subscription;
  const endpoint = sub?.endpoint;
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1024) {
    return json({ error: 'invalid endpoint' }, 400);
  }

  if (body.action === 'delete') {
    await sql`delete from public.push_subscriptions where endpoint = ${endpoint}`;
    return json({ ok: true, deleted: true });
  }

  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (typeof p256dh !== 'string' || !B64U.test(p256dh) || p256dh.length < 80 || p256dh.length > 100) {
    return json({ error: 'invalid p256dh' }, 400);
  }
  if (typeof auth !== 'string' || !B64U.test(auth) || auth.length < 16 || auth.length > 32) {
    return json({ error: 'invalid auth' }, 400);
  }

  const s = body.settings ?? {};
  const times = Array.isArray(s.times) ? [...new Set(s.times.filter((t) => typeof t === 'string' && TIME.test(t)))].sort().slice(0, 6) : [];
  const days = Array.isArray(s.days) ? [...new Set(s.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  const timezone = typeof s.timezone === 'string' && validTimeZone(s.timezone) ? s.timezone : 'Asia/Jakarta';
  const enabled = s.enabled === true;
  const skipWhenDone = s.skipWhenDone !== false;
  const pending = Number.isInteger(body.pending) && body.pending >= 0 ? Math.min(body.pending, 9999) : 0;

  await sql`
    insert into public.push_subscriptions
      (endpoint, p256dh, auth, enabled, times, days, timezone, skip_when_done, pending, updated_at)
    values
      (${endpoint}, ${p256dh}, ${auth}, ${enabled}, ${times}, ${days}, ${timezone}, ${skipWhenDone}, ${pending}, now())
    on conflict (endpoint) do update set
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      enabled = excluded.enabled,
      times = excluded.times,
      days = excluded.days,
      timezone = excluded.timezone,
      skip_when_done = excluded.skip_when_done,
      pending = excluded.pending,
      updated_at = now()`;

  return json({ ok: true });
});
