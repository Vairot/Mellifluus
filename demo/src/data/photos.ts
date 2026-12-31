// The places that wait for the café's own photos. How to take them: FOTOS.md.
// Put the file into public/img/ and write its path here, for example "/img/waffel.webp". The page does the rest.
// Without a photo the demo shows an empty comb cell; with live: true the empty place is simply left out.
type Place = { src: string | null; what: string };

export const photos: Record<"fruehstueck" | "toasts" | "suess" | "special", Place> = {
  fruehstueck: { src: null, what: "Ein Frühstücksteller, von schräg oben" },
  toasts: { src: null, what: "Ein Toast, ganz nah" },
  suess: { src: null, what: "Eine Waffel mit Ihrem Lieblingsbelag" },
  special: { src: null, what: "Das Getränk dieses Monats, vor ruhigem Hintergrund" },
};
