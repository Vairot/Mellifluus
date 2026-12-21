// Lokaler Testserver: liefert die Seiten UND /api/sync (wie Vercel). Start: npm run dev:api  ->  http://localhost:3100/qr.html
// Für Live-Modus-Tests ohne Vercel. (Stripe /api/checkout gibt es hier nicht; die Bestellseite nimmt dann die simulierte Zahlung.)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = await import(path.join(root, 'api/sync.js'));
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json'};
const port = Number(process.env.PORT || 3100);

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${port}`);
  if (u.pathname === '/api/sync') {
    const handler = api[req.method];
    if (!handler) { res.writeHead(405); res.end(); return; }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const out = await handler(new Request(u, {method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined}));
    res.writeHead(out.status, {'content-type': 'application/json'});
    res.end(await out.text());
    return;
  }
  const file = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}/qr.html`));
