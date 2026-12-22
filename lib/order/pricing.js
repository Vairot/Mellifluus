export const euro = (cents) =>
  (cents / 100).toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});
