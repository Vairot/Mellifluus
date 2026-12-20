// Vercel Function: POST /api/sanity-rebuild
//
// Sanity calls this when staff publish, change or delete a Monatsspecial. It checks the
// webhook signature and then triggers the Vercel deploy hook, so the site rebuilds and
// build.js downloads the new posters (live after ~1-2 minutes).
//
// Why not point the Sanity webhook straight at the deploy hook? That works too, but then
// anyone who sees the hook URL can start builds. Here the deploy hook URL stays a secret
// in Vercel, and only requests signed with the shared secret get through.
//
// Environment variables (Vercel -> Project -> Settings -> Environment Variables, Production):
//   VERCEL_DEPLOY_HOOK_URL   the deploy hook URL (Settings -> Git -> Deploy Hooks)
//   SANITY_WEBHOOK_SECRET    the "Secret" entered in the Sanity webhook
// Setup steps: MONATSSPECIAL-SETUP.md, part E.

import {createHmac, timingSafeEqual} from 'node:crypto';

const MAX_AGE_MS = 5 * 60 * 1000; // refuse signatures older than 5 minutes (replays)

// Sanity's header looks like "t=<unix ms>,v1=<base64url HMAC-SHA256 of `${t}.${body}`>"
// (same scheme as the @sanity/webhook package).
export function isValidSignature(body, header, secret, now = Date.now()) {
  const match = /^t=(\d+)[, ]+v1=([^, ]+)$/.exec((header || '').trim());
  if (!match || !secret) return false;
  const timestamp = Number(match[1]);
  if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > MAX_AGE_MS) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(match[2]);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (status, data) => Response.json(data, {status});

export async function POST(request) {
  const secret = process.env.SANITY_WEBHOOK_SECRET;
  const hookUrl = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!secret || !hookUrl) {
    console.error('sanity-rebuild: SANITY_WEBHOOK_SECRET or VERCEL_DEPLOY_HOOK_URL is not set');
    return json(500, {ok: false, error: 'not configured'});
  }

  const body = await request.text();
  if (!isValidSignature(body, request.headers.get('sanity-webhook-signature'), secret)) {
    return json(401, {ok: false, error: 'invalid signature'});
  }

  const res = await fetch(hookUrl, {method: 'POST'});
  if (!res.ok) {
    console.error(`sanity-rebuild: deploy hook answered ${res.status}`);
    return json(502, {ok: false, error: `deploy hook ${res.status}`});
  }
  return json(200, {ok: true});
}

export function GET() {
  return json(405, {ok: false, error: 'use POST'});
}
