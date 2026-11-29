// serve.ts — tiny static server for playing Tumbleworks locally.
// Serves game/ at http://localhost:8080 with the right content types and
// no caching, so a browser always loads the files just written.

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const port = Number(process.env.PORT ?? 8080);

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((request, response) => {
  const urlPath = decodeURIComponent((request.url ?? '/').split('?')[0]);
  const wanted = urlPath === '/' ? '/index.html' : urlPath;
  const filePath = normalize(join(gameRoot, wanted));
  const insideGame = filePath.startsWith(gameRoot);
  const servable = insideGame && existsSync(filePath) && statSync(filePath).isFile();
  if (!servable) {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not found');
    return;
  }
  const contentType = CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream';
  response.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
  response.end(readFileSync(filePath));
});

server.listen(port, () => {
  console.log(`tumbleworks served at http://localhost:${port}`);
});
