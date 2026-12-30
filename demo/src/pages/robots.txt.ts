import { business as b } from "../data/business.ts";
// Test versions stay readable for crawlers so that they see the noindex tag.
export const GET = () => new Response(`User-agent: *\nAllow: /\n${b.live ? `Sitemap: ${new URL("/sitemap.xml", b.url)}\n` : ""}`);
