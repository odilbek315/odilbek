// Tiny static server for the third-party test site on http://localhost:5180 (a different origin
// from the dashboard on :5173). Every GET except /__health serves fixtures/test-site.html with the
// current snippet injected; tests store the snippet copied from the UI with PUT /__snippet.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const template = readFileSync(path.join(here, '../fixtures/test-site.html'), 'utf8');
const PORT = Number(process.env.E2E_SITE_PORT ?? 5180);
let snippet = '';

createServer((req, res) => {
  if (req.url === '/__health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  if (req.method === 'PUT' && req.url === '/__snippet') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c) => {
      body += c;
      if (body.length > 4096) req.destroy();
    });
    req.on('end', () => {
      snippet = body;
      res.writeHead(204).end();
    });
    return;
  }
  if (req.method !== 'GET') {
    res.writeHead(405).end();
    return;
  }
  if (req.url === '/favicon.ico') {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(template.replace('<!-- PA_SNIPPET -->', snippet));
}).listen(PORT, 'localhost', () => console.log(`[e2e] test site on http://localhost:${PORT}`));
