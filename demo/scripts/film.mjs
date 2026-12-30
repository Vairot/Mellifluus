// Turns one video into the frames a scroll film needs: npm run film -- clip.mp4 [name] [every]
// Writes public/film/<name>/ (1080 px on the short side) and <name>-s/ (720 px), never larger than the video.
// Keeps every frame: with every second one, movement looked choppy. 2 halves the weight. Needs ffmpeg.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const [video, name = "film", every = "1"] = process.argv.slice(2);
if (!video || !(Number.isInteger(Number(every)) && Number(every) > 0)) { console.error("Usage: npm run film -- clip.mp4 [name] [every]"); process.exit(1); }
for (const [folder, side] of [[name, 1080], [`${name}-s`, 720]]) {
  const dir = join("public/film", folder);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-i", video, "-vf", `select='not(mod(n,${every}))',scale='if(gt(iw,ih),-2,min(iw,${side}))':'if(gt(iw,ih),min(ih,${side}),-2)':flags=lanczos`,
    "-fps_mode", "vfr", "-c:v", "libwebp", "-quality", "74", "-start_number", "0", join(dir, "%03d.webp")]);
  const files = readdirSync(dir);
  const total = files.reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
  console.log(`${dir}: ${files.length} frames (data-frames="${files.length}"), ${(total / 1e6).toFixed(1)} MB`);
}
