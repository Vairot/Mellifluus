// Verbindung zum Server: regelmäßig den Stand abholen, Aktionen senden. Der Server ist die Wahrheit,
// hier wird nichts gerechnet oder gespeichert.

// load() liefert die Daten; every(state) die Pause bis zum nächsten Abholen in ms.
function watch(load, onState, every) {
  let state = {orders: [], soldOut: [], today: [], paused: false, payment: null, loaded: false, online: true};
  let timer = null;
  let run = 0;
  async function refresh() {
    const mine = ++run;
    clearTimeout(timer);
    let next;
    try {
      next = {...(await load()), loaded: true, online: true};
    } catch (err) {
      if (err.status === 401) return onState(state, err);
      next = {online: false, error: err.message};
    }
    if (mine !== run) return; // eine neuere Abfrage läuft schon
    state = {...state, ...next};
    onState(state);
    timer = setTimeout(refresh, every(state));
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  return {
    refresh,
    get: () => state,
    // Frisch bestellt: sofort anzeigen, ohne auf die nächste Abfrage zu warten.
    add: (order) => { run++; state = {...state, orders: [...state.orders.filter((o) => o.id !== order.id), order]}; onState(state); refresh(); },
  };
}

async function request(url, options) {
  let res;
  let data;
  try {
    // ?. : ältere Tablets kennen AbortSignal.timeout nicht und sollen trotzdem laufen.
    res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout?.(10000), ...options});
    data = await res.json().catch((err) => { if (res.ok) throw err; return {}; });
  } catch {
    throw new Error('Keine Verbindung zum Server.'); // ohne status: Ausgang unbekannt
  }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Keine Verbindung zum Server.'), {status: res.status});
  return data;
}
const post = (url, body, headers) => request(url, {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify(body)});

export function watchGuest(ids, table, onState) {
  const open = (s) => s.called || s.orders.some((o) => !o.served);
  return watch(() => request(`/api/order?ids=${ids().join(',')}&table=${encodeURIComponent(table() || '')}`), onState, (s) => (document.hidden ? 60000 : open(s) ? 5000 : 10000));
}
export const placeOrder = (body) => post('/api/order', body);
export const callService = (table, visit) => post('/api/order', {table, call: true, visit});
export const findOrder = async (id) => (await request(`/api/order?ids=${id}`)).orders[0];

// Schlüssel aus dem privaten Link (station.html?s=kueche#key=…, chef.html#key=…); das Gerät merkt ihn sich.
const KEY_STORE = location.pathname.includes('chef') ? 'mellifluus-chef-key' : 'mellifluus-staff-key';
const linkKey = new URLSearchParams(location.hash.slice(1)).get('key');
if (linkKey) localStorage.setItem(KEY_STORE, linkKey);
const headers = () => ({'x-staff-key': localStorage.getItem(KEY_STORE) || ''});
export const watchStaff = (onState) => watch(() => request('/api/staff', {headers: headers()}), onState, () => 4000);
export const staffAction = (body) => post('/api/staff', body, headers());
export const loadKarte = () => request('/api/karte?alle=1', {headers: headers()});
export const karteAction = (body) => post('/api/karte', body, headers());
// Fotos brauchen im Mobilfunk länger als die üblichen 10 Sekunden.
export const uploadPhoto = async (blob) => (await request('/api/karte?foto=1', {method: 'POST', body: blob, headers: headers(), signal: AbortSignal.timeout?.(60000)})).photo;

// Kleine Anzeige, wenn die Verbindung fehlt.
export function offlineBadge(online) {
  let badge = document.querySelector('.o-live');
  if (!badge) {
    badge = Object.assign(document.createElement('div'), {className: 'o-live o-live-off', textContent: 'Keine Verbindung', hidden: true});
    badge.setAttribute('role', 'status');
    document.body.appendChild(badge);
  }
  badge.hidden = online;
}
