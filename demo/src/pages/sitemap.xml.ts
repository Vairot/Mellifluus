import { business as b } from "../data/business.ts";
const own = Object.keys(import.meta.glob("./**/*.astro"))
  .map((f) => f.slice(1).replace(/(index)?\.astro$/, ""))
  .filter((p) => !["/404", "/impressum", "/datenschutz"].includes(p));
export const GET = () =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${own.map((p) => `<url><loc>${new URL(p, b.url)}</loc></url>`).join("")}</urlset>`, { headers: { "Content-Type": "application/xml" } });
