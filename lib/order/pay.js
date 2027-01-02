// Name des Gasts, Trinkgeld und alle Texte zur Zahlart, für Bestellseite, Bildschirme und Server.

const CASH = 'Bar'; // Barzahlung umbenennen: nur hier

export const PAY_TEXT = {
  cashChoice: `${CASH} bezahlen (beim Service)`,
  cashHint: 'Die Bestellung geht sofort los. Bezahlt wird beim Service am Tisch.',
  digitalChoice: 'Digital bezahlen',
  digitalTestHint: 'Testmodus: Es wird kein Geld abgebucht.',
  digitalStripeHint: 'Sie werden zur sicheren Bezahlseite von Stripe weitergeleitet.',
  cashFirstHint: 'Bitte zahlen Sie beim Service, dann geht die Bestellung los.',
  due: `Noch zu bezahlen (${CASH}, beim Service)`,
  paid: 'Bezahlt',
  staffTitle: `Kassieren (${CASH})`,
  staffDone: 'Gerade kassiert',
  noMethod: 'Bitte wählen Sie eine Zahlart.',
  tip: 'Trinkgeld',
};

export const PAY_NAMES = {test: 'Testzahlung', stripe: 'Online (Stripe)', cash: CASH};

export const NAME_MAX = 20;
export const NAME_ERROR = `Bitte geben Sie Ihren Namen ein (höchstens ${NAME_MAX} Zeichen).`;
// null = kein brauchbarer Name. Steuer- und unsichtbare Zeichen fliegen raus.
export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim();
  return name.length <= NAME_MAX && /[\p{L}\p{N}]/u.test(name) ? name : null;
}

// Trinkgeld in Cent. Es steht getrennt von Positionen, Summe und MwSt.
export const TIP_MAX = 5000;
export const TIP_ERROR = `Bitte geben Sie ein Trinkgeld zwischen 0 und ${TIP_MAX / 100} € ein.`;
export const isTip = (tip) => Number.isInteger(tip) && tip >= 0 && tip <= TIP_MAX;
export const toPay = (order) => order.total + (order.tip || 0);
// Eingabe „1,50“ oder „2“ -> Cent; null = ungültig.
export function parseTip(text) {
  const m = /^\s*(\d{1,3})(?:[.,](\d{1,2}))?\s*€?\s*$/.exec(text);
  const tip = m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : NaN;
  return isTip(tip) ? tip : null;
}
