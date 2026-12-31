# Photos the page is waiting for

The demo shows **sample pictures made with AI** (Google Flow, 31 December 2026), each marked "Beispielbild (KI)".
They are not the café's food. With `live: true` they are never shown; the place stays empty until a real photo is here.
The room, the drinks cut out from the specials posters (December: Instagram, 29.11.2026) and the coffee photos are real.

| Place on the page | Real photo wanted | File now (AI sample) |
|---|---|---|
| Menu, tab "Frühstück" | one breakfast plate, from above at an angle | `fruehstueck.webp` |
| Menu, tab "Toasts" | one toast, close up | `toast.webp` |
| Menu, tab "Süßes" | one waffle with its topping | `waffel.webp` |
| Monatsspecials, "Nächstes Special" | this month's drink, calm background | `special.webp` |
| Specials story and first special card (film) | a short upright film of the drink being made, one take | `video/mocktail.mp4`, still `img/s-mocktail.webp` (AI, "Beispielvideo (KI)") |

How to take them: by the window in daylight, no flash and no filter, phone held upright, the same spot for all of them.
Send the original files. Then put the file into `public/img/`, its path into `src/data/photos.ts` and set `sample: false`.

Also useful later: the next month's drink for the first screen (on a plain background, so it can be cut out),
the room from two corners in daylight, and hands at work.
