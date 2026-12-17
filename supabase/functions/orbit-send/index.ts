// @ts-nocheck — plain JS kept in a .ts file so it runs unchanged on Supabase Edge Functions
// Orbit — sends reminder pushes. pg_cron calls this every 5 minutes.
// Deploy with "Verify JWT" turned OFF; access is checked with the x-cron-secret header.
import postgres from 'npm:postgres@3.4.5';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 });
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'https://github.com/fixxyinhere/todolist-';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
const WINDOW_MINUTES = 15; // a reminder still goes out if the cron run is up to 15 minutes late

// ===== WEBPUSH BEGIN (RFC 8291 payload encryption + RFC 8292 VAPID), WebCrypto only =====
const enc = new TextEncoder();

function b64uToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64u(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function ecJwk(publicRaw, d) {
  const jwk = { kty: 'EC', crv: 'P-256', x: bytesToB64u(publicRaw.slice(1, 33)), y: bytesToB64u(publicRaw.slice(33, 65)) };
  if (d) jwk.d = d;
  return jwk;
}

// Encrypts `plaintext` for one subscription. `fixed` is only for tests (RFC 8291 example vector).
async function encryptPayload(p256dhB64u, authB64u, plaintext, fixed) {
  const uaPublic = b64uToBytes(p256dhB64u);
  const authSecret = b64uToBytes(authB64u);
  let asPublic;
  let asPrivate;
  if (fixed) {
    asPublic = b64uToBytes(fixed.asPublic);
    asPrivate = await crypto.subtle.importKey('jwk', ecJwk(asPublic, fixed.asPrivate), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  } else {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    asPrivate = pair.privateKey;
  }
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPrivate, 256));

  const prkKey = await hmac(authSecret, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = fixed ? b64uToBytes(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const padded = concat(typeof plaintext === 'string' ? enc.encode(plaintext) : plaintext, new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));

  const rs = 4096;
  const header = concat(salt, new Uint8Array([(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPublic.length]), asPublic);
  return concat(header, cipher);
}

let signingKey = null;
const jwtCache = new Map();
async function vapidAuthorization(endpoint) {
  const aud = new URL(endpoint).origin;
  const cached = jwtCache.get(aud);
  if (cached) return cached;
  if (!signingKey) {
    signingKey = await crypto.subtle.importKey('jwk', ecJwk(b64uToBytes(VAPID_PUBLIC_KEY), VAPID_PRIVATE_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  const header = bytesToB64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = bytesToB64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUBJECT })));
  const unsigned = `${header}.${claims}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, enc.encode(unsigned)));
  const value = `vapid t=${unsigned}.${bytesToB64u(sig)}, k=${VAPID_PUBLIC_KEY}`;
  jwtCache.set(aud, value);
  return value;
}

async function sendPush(sub, payload) {
  const body = await encryptPayload(sub.p256dh, sub.auth, JSON.stringify(payload));
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint),
      TTL: '1800',
      Urgency: 'high', // a reminder is time-bound: 'normal' lets FCM/APNs hold it until the device wakes
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
    },
    body,
  });
}
// ===== WEBPUSH END =====

const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function localNow(timeZone, now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), dow: DOW[p.weekday] };
}

// The reminder slot that is due right now for this subscription, or null.
function dueSlot(s, now) {
  let local;
  try { local = localNow(s.timezone, now); } catch { local = localNow('Asia/Jakarta', now); }
  if (!s.days.includes(local.dow)) return null;
  for (const t of [...s.times].sort().reverse()) {
    const [h, m] = t.split(':').map(Number);
    const late = local.minutes - (h * 60 + m);
    if (late >= 0 && late < WINDOW_MINUTES) return `${local.date}T${t}`;
  }
  return null;
}

Deno.serve(async (req) => {
  if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) {
    return new Response('forbidden', { status: 403 });
  }
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return Response.json({ error: 'VAPID keys are not set' }, { status: 500 });
  }
  const now = new Date();
  const subs = await sql`select * from public.push_subscriptions where enabled`;
  const result = { checked: subs.length, sent: 0, skipped: 0, removed: 0, failed: 0 };

  for (const s of subs) {
    const slot = dueSlot(s, now);
    if (!slot || s.last_sent_slot === slot) continue;
    // claim the slot first so an overlapping run cannot send it twice
    const claimed = await sql`
      update public.push_subscriptions set last_sent_slot = ${slot}
      where id = ${s.id} and last_sent_slot is distinct from ${slot}
      returning id`;
    if (!claimed.length) continue;
    if (s.skip_when_done && s.pending === 0) { result.skipped++; continue; }

    const payload = s.pending > 0
      ? { title: `${s.pending} tugas belum selesai`, body: 'Buka Orbit untuk melihat daftarmu.' }
      : { title: 'Pengingat Orbit', body: 'Tidak ada tugas tersisa. Nikmati harimu.' };
    try {
      const res = await sendPush(s, payload);
      if (res.status === 404 || res.status === 410) {
        await sql`delete from public.push_subscriptions where id = ${s.id}`;
        result.removed++;
      } else if (res.ok) {
        result.sent++;
      } else {
        result.failed++;
        console.error('push failed', res.status, await res.text().catch(() => ''));
      }
    } catch (err) {
      result.failed++;
      console.error('push error', err);
    }
  }
  return Response.json(result);
});
