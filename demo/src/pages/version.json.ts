// Which commit is online? Read by scripts/live.mjs after a release.
import { execSync } from "node:child_process";
import { business } from "../data/business.ts";

function commit(): string {
  const given = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.COMMIT_REF ?? process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA;
  if (given) return given;
  try { return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return "unknown"; }
}
export const GET = () => new Response(JSON.stringify({ commit: commit(), live: business.live }), { headers: { "Content-Type": "application/json" } });
