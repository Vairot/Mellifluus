// Lokaler Testserver: liefert die Seiten UND die /api-Funktionen (wie Vercel). Start: npm run dev  ->  http://localhost:3100/qr.html
// Bestellungen liegen dabei im Arbeitsspeicher, Zahlung ist eine Testzahlung. Die Links der Bildschirme stehen beim Start in der Konsole.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.STAFF_KEY ||= 'nur-lokal-zum-testen'; // nur lokal
process.env.CHEF_KEY ||= 'nur-lokal-fuer-den-chef';
const apis = Object.fromEntries(await Promise.all(['order', 'staff', 'stripe-webhook', 'karte'].map(async (n) => [`/api/${n}`, await import(path.join(root, `api/${n}.js`))])));
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json'};
const port = Number(process.env.PORT || 3100);
// Testknöpfe auf qr.html: öffnen die privaten Seiten samt Schlüssel.
const testLinks = {'/testen/chef': `/chef.html#key=${process.env.CHEF_KEY}`,
  ...Object.fromEntries(['kueche', 'bar', 'service'].map((s) => [`/testen/${s}`, `/station.html?s=${s}#key=${process.env.STAFF_KEY}`]))};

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
  if (testLinks[u.pathname]) { res.writeHead(302, {location: testLinks[u.pathname]}); res.end(); return; }
  if (u.pathname.startsWith('/data/karte')) { res.writeHead(404); res.end(); return; }
  const file = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log([`http://localhost:${port}/qr.html`, ...Object.values(testLinks).map((link) => `http://localhost:${port}${link}`)].join('\n')));
