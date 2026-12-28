// Serves dist/ the way GitHub Pages does: under /<repository>/, with a real 404 elsewhere.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

export function serve({ dir = 'dist', port = 4173, base = '/gym-log/' } = {}) {
  const root = resolve(dir);
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname === base.slice(0, -1)) {
      res.writeHead(301, { Location: base }).end();
      return;
    }
    const file = normalize(join(root, decodeURIComponent(pathname.slice(base.length)) || 'index.html'));
    try {
      if (!pathname.startsWith(base) || !file.startsWith(root + sep)) throw new Error('outside site');
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'max-age=600',
      });
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  });
  return new Promise((done) => server.listen(port, () => done(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await serve();
  console.log('Gym Log production build: http://localhost:4173/gym-log/');
}
