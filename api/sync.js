// Vercel Function: /api/sync — gemeinsamer Ereignis-Speicher für die QR-Demo über mehrere Geräte
// (Gast-Handy, Küchen- und Bar-Tablet). Die Seiten teilen sich einen "Raum" (Code in der Adresse).
//
//   GET  /api/sync?room=ABCD&since=0   -> {ops: [...ab Position since], n, store}
//   POST /api/sync {room, ops, since}  -> hängt ops an, antwortet wie GET (inkl. der neuen Einträge)
//
// Speicher: Mit einer Upstash-Redis-/Vercel-KV-Datenbank (Umgebungsvariablen KV_REST_API_URL und
// KV_REST_API_TOKEN bzw. UPSTASH_REDIS_REST_URL und UPSTASH_REDIS_REST_TOKEN) bleibt alles zuverlässig
// erhalten. Ohne Datenbank liegt der Verlauf im Arbeitsspeicher der Funktion: für eine kurze Vorführung oft
// ausreichend, aber nicht garantiert (Vercel kann Instanzen jederzeit wechseln). GET zeigt unter "store",
// welche Variante läuft. Es werden nur Test-Bestellungen der Demo gespeichert (2 Tage, dann gelöscht).
// Setup: QR-BESTELLUNG.md, Abschnitt "Mehrere Geräte".

const ROOM = /^[a-z0-9]{4,16}$/i;
const TYPES = new Set(['create', 'station', 'served', 'soldout', 'mode', 'reset']);
const MAX_OPS_PER_POST = 20;
const MAX_GOSSIP_OPS = 300; // ohne Datenbank bringt jedes Gerät seinen Verlauf mit
const MAX_OP_BYTES = 6000;
const MAX_LOG = 5000;
const TTL_SECONDS = 2 * 24 * 3600;

const STATIONS = new Set(['kitchen', 'bar']);
const STATUS = new Set(['neu', 'in-arbeit', 'fertig']);
const isStr = (x, max = 80) => typeof x === 'string' && x.length <= max;

// Prüft die Form eines Eintrags, damit kein Gerät den Raum mit kaputten Daten lahmlegen kann.
function validOp(op) {
  switch (op.type) {
    case 'create': {
      const o = op.order;
      return o && typeof o === 'object' && isStr(o.id) && Array.isArray(o.lines) && o.lines.length <= 40
        && o.stations && typeof o.stations === 'object' && Object.keys(o.stations).every((k) => STATIONS.has(k) && STATUS.has(o.stations[k]))
        && o.times && typeof o.times === 'object' && Number.isFinite(o.createdAt) && Number.isFinite(o.paidAt);
    }
    case 'station': return isStr(op.orderId) && STATIONS.has(op.station) && STATUS.has(op.status);
    case 'served': return isStr(op.orderId) && typeof op.served === 'boolean' && (op.station == null || STATIONS.has(op.station));
    case 'soldout': return isStr(op.item) && typeof op.on === 'boolean';
    case 'mode': return ['tisch', 'nummer', 'beides'].includes(op.mode);
    default: return true; // reset
  }
}

const json = (status, data) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

const redisUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const store = redisUrl && redisToken ? 'redis' : 'memory';

const memory = (globalThis.__mellifluusRooms ||= new Map()); // room -> Map(id -> Text)
const instance = (globalThis.__mellifluusInstance ||= Math.random().toString(36).slice(2, 8));

async function redis(commands) {
  const res = await fetch(`${redisUrl}/pipeline`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${redisToken}`, 'Content-Type': 'application/json'},
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  const out = await res.json();
  return out.map((r) => { if (r.error) throw new Error(r.error); return r.result; });
}

async function append(room, items) {
  const key = `mellifluus:room:${room}`;
  if (store === 'redis') {
    const [len] = await redis([['LLEN', key]]);
    if (len + items.length > MAX_LOG) return false;
    if (items.length) await redis([['RPUSH', key, ...items], ['EXPIRE', key, TTL_SECONDS]]);
    return true;
  }
  const map = memory.get(room) || new Map();
  for (const text of items) map.set(JSON.parse(text).id, text); // doppelte Einträge (gleiche id) zählen nur einmal
  if (map.size > MAX_LOG) return false;
  memory.set(room, map);
  if (memory.size > 200) memory.delete(memory.keys().next().value); // alte Räume nicht ewig halten
  return true;
}

async function read(room, since) {
  const key = `mellifluus:room:${room}`;
  if (store === 'redis') {
    const [list, len] = (await redis([['LRANGE', key, since, -1], ['LLEN', key]]));
    return {ops: list.map((x) => JSON.parse(x)), n: len};
  }
  // Ohne Datenbank kann jede Server-Instanz einen anderen Stand haben: immer alles liefern, nach Zeit sortiert;
  // die Geräte gleichen die Instanzen untereinander ab.
  const ops = [...(memory.get(room) || new Map()).values()].map((x) => JSON.parse(x))
    .sort((a, b) => (a.t - b.t) || (a.id < b.id ? -1 : 1));
  return {ops, n: ops.length};
}

const validRoom = (room) => typeof room === 'string' && ROOM.test(room);
const validSince = (s) => Number.isInteger(s) && s >= 0 && s <= MAX_LOG;

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const room = params.get('room');
  if (!room) return json(200, {ok: true, store, instance});
  const since = Number(params.get('since') || 0);
  if (!validRoom(room) || !validSince(since)) return json(400, {error: 'Ungültige Anfrage.'});
  try {
    return json(200, {...(await read(room, since)), store, instance});
  } catch {
    return json(502, {error: 'Speicher nicht erreichbar.'});
  }
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return json(400, {error: 'Ungültige Anfrage.'}); }
  const {room, ops, since = 0} = body || {};
  if (!validRoom(room) || !validSince(since) || !Array.isArray(ops) || ops.length > (body.gossip ? MAX_GOSSIP_OPS : MAX_OPS_PER_POST)) {
    return json(400, {error: 'Ungültige Anfrage.'});
  }
  const items = [];
  for (const op of ops) {
    const text = JSON.stringify(op);
    if (!op || typeof op !== 'object' || !TYPES.has(op.type) || typeof op.id !== 'string' || op.id.length > 40
      || !Number.isFinite(op.t) || text.length > MAX_OP_BYTES || !validOp(op)) {
      return json(400, {error: 'Ungültiger Eintrag.'});
    }
    items.push(text);
  }
  try {
    if (!(await append(room, items))) return json(409, {error: 'Der Raum ist voll. Bitte einen neuen Raum starten.'});
    return json(200, {...(await read(room, since)), store, instance});
  } catch {
    return json(502, {error: 'Speicher nicht erreichbar.'});
  }
}
