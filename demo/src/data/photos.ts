// The places for the café's own photos. How to take them: FOTOS.md.
// Food photos come from the café's own Instagram; the owner confirms them before the page goes live.
// With live: true a sample picture (made with AI) is never shown: the place is left out until a real photo is here.
type Place = { src: string | null; sample: boolean; alt: string; what: string };

// One switch back to the set made with Google Flow on 31 December 2026 (AI pictures and the film, each marked).
// false: the café's Instagram photos, and no AI picture or film anywhere on the page.
const FLOW = false;

const flow = (file: string, alt: string, what: string): Place => ({ src: `/img/ki/${file}.webp`, sample: true, alt, what });
const own = (file: string, alt: string, what: string): Place => ({ src: `/img/${file}.webp`, sample: false, alt, what });

const plate = "Ein Frühstücksteller, von schräg oben", close = "Ein Toast, ganz nah", topping = "Eine Waffel mit Ihrem Lieblingsbelag";

export const photos: Record<"fruehstueck" | "toasts" | "suess" | "special" | "film", Place> = {
  fruehstueck: FLOW ? flow("fruehstueck", "Frühstücksteller mit Hähnchenbrust, Käse, Marmelade, Brötchen und Croissant", plate)
    : own("eggs", "Turkish Eggs auf Joghurt mit Feta, Dill und geröstetem Brot", plate),
  toasts: FLOW ? flow("toast", "Sauerteigtoast mit Avocadocreme, Ei und Sprossen", close)
    : own("toast", "Toasts mit Avocado, Ei und Sprossen auf zwei Tellern", close),
  suess: FLOW ? flow("waffel", "Waffel mit Beeren, Sahne und Puderzucker", topping)
    : own("waffel", "Waffel mit Sahne, frischen Erdbeeren und Erdbeersauce", topping),
  // A card for the drink to come: only with the AI set.
  special: { ...flow("special", "Iced Latte im Glas auf einem Holzbrett", "Das Getränk dieses Monats, vor ruhigem Hintergrund"), src: FLOW ? "/img/ki/special.webp" : null },
  // The film of the December mocktail was made from a description and its glass is not the café's, so it is off.
  film: { src: FLOW ? "/video/mocktail.mp4" : null, sample: true, alt: "Ein Winter-Mocktail entsteht: Eis und Kirschen fallen ins Glas, Saft und Tonic fließen, Zuckerstange und Minze kommen dazu", what: "Ein kurzer Film, wie das Special entsteht (hochkant)" },
};

export const POSTER = "/img/s-mocktail.webp";
export const SAMPLE_FILM = "KI-Video, nicht das Original";

export const SAMPLE = "Beispielbild (KI)";

/** The picture a place may show now, or null. */
export const shown = (place: Place, live: boolean) => (place.sample && live ? null : place.src);
