// Lokaler Testserver: liefert die Seiten UND die /api-Funktionen (wie Vercel). Start: npm run dev
// Der Link der Küchenchef-Seite steht beim Start in der Konsole; Gespeichertes landet in data/karte, nie in der echten Karte.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.CHEF_KEY ||= 'nur-lokal-fuer-den-chef'; // nur lokal
const apis = {'/api/karte': await import('../api/karte.js')};
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json'};
const port = Number(process.env.PORT || 3000);

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${port}`);
  if (apis[u.pathname]) {
    const handler = apis[u.pathname][req.method];
    if (!handler) { res.writeHead(405); res.end(); return; }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const out = await handler(new Request(u, {method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined}));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
    return;
  }
  if (u.pathname.startsWith('/data/karte')) { res.writeHead(404); res.end(); return; }
  const file = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}/\nhttp://localhost:${port}/chef.html#key=${process.env.CHEF_KEY}`));
