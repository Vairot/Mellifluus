// Abhol-Bildschirm für die Theke (Fernseher oder Tablet): welche Nummern sind in Arbeit,
// welche können abgeholt werden. Wie im Schnellrestaurant.

import {subscribe} from './store.js';

const prep = document.getElementById('preparing');
const ready = document.getElementById('ready');
let seenReady = null;

subscribe((state) => {
  const open = state.orders.filter((o) => !o.pickedUp);
  const isReady = (o) => Object.values(o.stations).every((s) => s === 'fertig');
  const r = open.filter(isReady);
  const p = open.filter((o) => !isReady(o));
  prep.innerHTML = p.map((o) => `<li>${o.number}</li>`).join('');
  // Neu fertige Nummern kurz hervorheben.
  ready.innerHTML = r.map((o) => `<li class="${seenReady && !seenReady.has(o.id) ? 'p-new' : ''}">${o.number}</li>`).join('');
  seenReady = new Set(r.map((o) => o.id));
});
