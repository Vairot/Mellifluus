// Empfehlungen auf der Bestellseite, als ids aus menu-data.js. Ausverkauftes wird automatisch ausgeblendet.

// "Unsere Empfehlung" oben auf der Karte. img ist optional: nur ein Foto, das genau diesen Artikel zeigt,
// klein gerechnet (ca. 200 px breit), z. B. {id: 'helva-latte', img: 'assets/images/picks/helva-latte.webp'}.
export const PICKS = [
  {id: 'helva-latte'},
  {id: 'turkisches-fruhstuck'},
  {id: 'mellifluus-special'},
];

// "Dazu passt:" beim Prüfen: die ersten zwei verfügbaren.
export const SWEET_WITH_DRINKS = ['tahin-helva', 'biscoff-lotus', 'lotus-helva'];
export const DRINKS_WITH_FOOD = ['cappuccino', 'homemade-bio-limonade', 'wasser'];
