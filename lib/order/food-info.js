// Allergene und Zusatzstoffe je Artikel (Felder allergens / additives in menu-data.js). Die Angaben liefert das Café.
// Fehlt das Feld oder ist die Liste leer, heißt das NICHT „keine“. Wirklich keine: ['keine'] eintragen.
export const FOOD_INFO = [['allergens', 'Allergene'], ['additives', 'Zusatzstoffe']];
export const NOT_ENTERED = 'noch nicht eingetragen';
export const infoText = (list) => (list?.length ? list.join(', ') : NOT_ENTERED);
