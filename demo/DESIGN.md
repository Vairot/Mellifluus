# Design method

The base has no look. This is how each client gets an expensive one that no other client has.
Read it before the three sketches.

## 1. Decide before any code, one line each
- **The one real thing** only this business has (a warm pool, a wood oven, one kind of cut). The first screen is made from it.
- **Paper, ink, one accent.** Whole sections may flip between paper and ink.
- **Two self-hosted faces:** one display face with character, one quiet text face. Headline at least 2.5 times the text.
- **One corner rule and one curve** (`--ease`).
- **One signature moment**: the thing that moves and reacts. Build it, then stop adding motion.

Look at three strong sites from neighbouring trades first and take one technique from each, never their design, text or pictures.

## 2. Pictures and video
Send the client this list: one 10 s clip held upright of the main thing, silent; five photos in window light
(the whole room, hands at work, one detail, one texture, the person if they agree in writing).
Without them the signature moment is made from type or code. A drawing built from simple shapes looks cheaper than none.
Stock pictures only as stand-ins marked "Beispielbild", only with the owner's yes, never shown as the client's own.
AI pictures (for example Google Flow) are optional and follow the same rule. Ask for the real material first. If you make
one, make one calm photo: in a test on 2026-12-26 it beat both a drawn background and a film of three AI shots, where the
animal looked different from shot to shot. A clip can work when it is one continuous shot that starts from the
approved photo. Check the tool's terms for commercial use before an order that goes live.
A hero video is a muted, `playsinline` loop of 6 to 15 s, about 1.5 MB on the phone, with a poster image, and a pause button.

## 3. Motion
- `src/styles/motion.css`: headline surfaces, first screen sinks on scroll, one number or picture grows.
- `src/lib/scene.ts`: your own fragment shader behind the first screen (water, light, smoke, cloth), with touch,
  scroll moods (`mood`), a photo or film the shader paints so a touch bends it (`picture`; keep it gentle on faces),
  pause, reduced motion, stop off screen and a CSS fallback built in. Write a new shader for every client.
- Scroll animations: write `animation-name` and `animation-timeline` as separate lines. The check fails otherwise.
- No GSAP or smooth-scroll library. Nothing that hides content until a script runs.

## 4. Signs of a cheap or AI-made page
A notice above the headline, pill buttons everywhere, all text bold, a standard wave or blob divider, equal cards,
decorative lines and dots, clip art or emoji, the same fade on every block, a form that looks like an app default.

## 5. Score before the client sees it
A second agent, not the builder, scores screenshots at 390 and 1280 px and the running page: 0, 1 or 2 per line.
Pass is 19 of 24 with no 0 on lines 1, 6 and 11. It must also watch the motion happen, not only read the CSS.

1. First phone screen: one headline, one line, one action, nothing covers it.
2. Two faces with clear contrast, one label style.
3. Paper, ink, one accent; no default gradients or shadows.
4. Shared edges; gaps between sections at least twice the gaps inside.
5. One corner rule; space separates, not boxes.
6. Pictures are real or from one drawn set.
7. Two facts only this business has, as real text.
8. The signature moment works; the rest is quiet and uses one curve.
9. Complete without JavaScript and with reduced motion; no layout jumps.
10. Prices and form designed as carefully as the first screen.
11. Contrast 4.5:1 (also over moving pictures), 44 px targets, fast on a phone.
12. Put a competitor's name on it: the page must then feel wrong.
