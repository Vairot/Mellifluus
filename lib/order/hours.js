// Öffnungszeiten für die Online-Bestellung. MIT index.html GLEICH HALTEN (Öffnungszeiten-Liste und
// data-from / data-to am #closureNotice); den Betriebsurlaub prüft scripts/test-order.mjs.

// Betriebsurlaub: erster / letzter Tag (inklusive) als JJJJ-MM-TT, leer = aus.
export const CLOSURE = {from: '2027-01-01', to: '2027-01-01'};

const HOURS_TEXT = 'Mo, Mi, Do 9–18 Uhr, Fr–So 9–19 Uhr, Feiertage 9–16 Uhr, Di Ruhetag';

// Gesetzliche Feiertage in NRW.
function isHoliday(day) {
  if (['01-01', '05-01', '10-03', '11-01', '12-25', '12-26'].includes(day.slice(5))) return true;
  const y = Number(day.slice(0, 4));
  // Ostersonntag (Gauß/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  const easter = Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  // Karfreitag, Ostermontag, Himmelfahrt, Pfingstmontag, Fronleichnam
  return [-2, 1, 39, 50, 60].includes((Date.parse(day) - easter) / 86400000);
}

// null = geöffnet, sonst der Hinweis für den Gast. Rechnet immer in deutscher Zeit.
export function closedMessage(at, closure = CLOSURE) {
  const [day, time] = new Date(at).toLocaleString('sv-SE', {timeZone: 'Europe/Berlin'}).split(' ');
  if (closure.from && day >= closure.from && day <= closure.to) {
    return 'Wir sind im Betriebsurlaub. Online-Bestellen ist gerade nicht möglich.';
  }
  const weekday = new Date(day).getUTCDay(); // 0 = Sonntag
  const end = isHoliday(day) ? '16:00' : [0, 5, 6].includes(weekday) ? '19:00' : '18:00';
  // Dienstag bleibt Ruhetag, auch wenn er ein Feiertag ist.
  if (weekday !== 2 && time >= '09:00' && time < end) return null;
  return `Wir haben gerade geschlossen, Online-Bestellen ist nicht möglich. Öffnungszeiten: ${HOURS_TEXT}.`;
}
