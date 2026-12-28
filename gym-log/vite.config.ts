import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** The policy is only added to production HTML; Vite's dev server needs inline styles. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'gym-log:csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * Writes the list of built files, and a version derived from their contents,
 * into sw.js. Any change to any file therefore produces a new cache.
 */
function precache(): Plugin {
  return {
    name: 'gym-log:precache',
    apply: 'build',
    writeBundle(options) {
      const dir = options.dir ?? resolve('dist');
      const swPath = join(dir, 'sw.js');
      const sw = readFileSync(swPath, 'utf8');
      const files = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((file) => file !== 'sw.js')
        .sort();

      const hash = createHash('sha256').update(sw);
      for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));

      const output = sw
        .replace('__PRECACHE_FILES__', () => JSON.stringify(files))
        .replace('__PRECACHE_VERSION__', () => JSON.stringify(hash.digest('hex').slice(0, 12)));
      if (output.includes('__PRECACHE_')) throw new Error('sw.js placeholders were not replaced');
      writeFileSync(swPath, output);
    },
  };
}

export default defineConfig({
  // Relative URLs work at a domain root and under /any-repository-name/ alike.
  base: './',
  plugins: [react(), contentSecurityPolicy(), precache()],
  build: {
    rollupOptions: {
      input: { index: resolve('index.html'), sw: resolve('src/sw.ts') },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
