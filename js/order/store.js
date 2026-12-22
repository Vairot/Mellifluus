// Verbindung zum Server.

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

// Schlüssel aus dem privaten Link (chef.html#key=…); das Gerät merkt ihn sich.
const KEY_STORE = 'mellifluus-chef-key';
const linkKey = new URLSearchParams(location.hash.slice(1)).get('key');
if (linkKey) localStorage.setItem(KEY_STORE, linkKey);
const headers = () => ({'x-staff-key': localStorage.getItem(KEY_STORE) || ''});
export const loadKarte = () => request('/api/karte?alle=1', {headers: headers()});
export const karteAction = (body) => post('/api/karte', body, headers());
// Fotos brauchen im Mobilfunk länger als die üblichen 10 Sekunden.
export const uploadPhoto = async (blob) => (await request('/api/karte?foto=1', {method: 'POST', body: blob, headers: headers(), signal: AbortSignal.timeout?.(60000)})).photo;
