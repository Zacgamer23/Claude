// Renders public/icons/icon.svg to the PNG sizes the manifest and iOS need.
// Only needed after changing the SVG; the PNGs are committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const targets = {
  'apple-touch-icon.png': 180,
  'icon-192.png': 192,
  'icon-512.png': 512,
  'icon-maskable-512.png': 512,
};

const browser = await chromium.launch();
for (const [name, size] of Object.entries(targets)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  writeFileSync(`public/icons/${name}`, await page.screenshot());
  await page.close();
}
await browser.close();
