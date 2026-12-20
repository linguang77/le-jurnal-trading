import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const url = `file:///${path.join(ROOT, 'src', 'ebook.html').replace(/\\/g, '/')}`;

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: 'new',
  timeout: 120000,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle0' });
await page.emulateMediaType('print');

const shots = [
  ['toc', '.toc'],
  ['ch02', '.chapter:nth-of-type(2)'],
  ['ch07', '.chapter:nth-of-type(7)'],
  ['glossary', '.back:first-of-type'],
];
for (const [name, selector] of shots) {
  const el = await page.$(selector);
  if (!el) { console.log('missing', selector); continue; }
  await el.screenshot({ path: path.join(HERE, '..', 'src', `preview-${name}.png`) });
  console.log('saved', name);
}

const cover = await browser.newPage();
await cover.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
await cover.goto(`file:///${path.join(ROOT, 'src', 'cover.html').replace(/\\/g, '/')}`, { waitUntil: 'load' });
await cover.emulateMediaType('print');
await cover.screenshot({ path: path.join(HERE, '..', 'src', 'preview-cover.png') });
console.log('saved cover');
await browser.close();
