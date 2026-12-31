// The places for the café's own photos. How to take them: FOTOS.md.
// Until the café sends real ones, the demo shows pictures made with AI (Google Flow) and marks each as "Beispielbild".
// With live: true a sample picture is never shown: the place is left out until a real photo is here.
// For a real photo: put the file into public/img/, write its path here and set sample to false.
type Place = { src: string | null; sample: boolean; alt: string; what: string };

export const photos: Record<"fruehstueck" | "toasts" | "suess" | "special" | "film", Place> = {
  fruehstueck: { src: "/img/fruehstueck.webp", sample: true, alt: "Frühstücksteller mit Hähnchenbrust, Käse, Marmelade, Brötchen und Croissant", what: "Ein Frühstücksteller, von schräg oben" },
  toasts: { src: "/img/toast.webp", sample: true, alt: "Sauerteigtoast mit Avocadocreme, Ei und Sprossen", what: "Ein Toast, ganz nah" },
  suess: { src: "/img/waffel.webp", sample: true, alt: "Waffel mit Beeren, Sahne und Puderzucker", what: "Eine Waffel mit Ihrem Lieblingsbelag" },
  special: { src: "/img/special.webp", sample: true, alt: "Iced Latte im Glas auf einem Holzbrett", what: "Das Getränk dieses Monats, vor ruhigem Hintergrund" },
  // A film instead of a picture: the mocktail of December 2026 being made. Its still is POSTER.
  film: { src: "/video/mocktail.mp4", sample: true, alt: "Ein Winter-Mocktail entsteht: Eis und Kirschen fallen ins Glas, Saft und Tonic fließen, Zuckerstange und Minze kommen dazu", what: "Ein kurzer Film, wie das Special entsteht (hochkant)" },
};

export const POSTER = "/img/s-mocktail.webp";
export const SAMPLE_FILM = "Beispielvideo (KI)";

export const SAMPLE = "Beispielbild (KI)";

/** The picture a place may show now, or null. */
export const shown = (place: Place, live: boolean) => (place.sample && live ? null : place.src);
