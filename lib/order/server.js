// Kleine Server-Helfer: Antworten, Berliner Datum, Zugang über den privaten Link.

import {createHash, timingSafeEqual} from 'node:crypto';

const env = process.env;
export const json = (status, data) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

export const today = (at) => (at ? new Date(at) : new Date()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});

// null = Zugang ok, sonst die Fehlerantwort. Der Schlüssel (mindestens 16 Zeichen) ist nicht zu erraten, darum keine Sperre nach Fehlversuchen.
export function checkStaff(request, name) {
  const key = env[name] || '';
  if (key.length < 16) return json(503, {error: `Zugang ist nicht eingerichtet (${name}, mindestens 16 Zeichen).`});
  const hash = (s) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(request.headers.get('x-staff-key') || ''), hash(key)) ? null : json(401, {error: 'Falscher Schlüssel.'});
}
