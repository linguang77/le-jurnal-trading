/** Render check: halaman pembaca E-BOOK di LE JURNAL TRADING. */
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: 'new',
  timeout: 120000,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://localhost:3000/ebooks/support-resistance', { waitUntil: 'networkidle2', timeout: 120000 });
await page.evaluate(() => {
  const skip = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Lewati'));
  if (skip) skip.click();
});
await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some((b) => /tamu/i.test(b.textContent || '')), { timeout: 60000 });
const clickedGuest = await page.evaluate(() => {
  const guest = Array.from(document.querySelectorAll('button, a, [role="button"]')).find((b) => b.textContent?.toLowerCase().includes('sebagai tamu'));
  if (guest) guest.click();
  return Boolean(guest);
});
console.log('guest clicked:', clickedGuest);
await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
console.log('after guest url:', page.url());
await page.goto('http://localhost:3000/ebooks/support-resistance', { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForSelector('article h2', { timeout: 60000 }).catch(() => {});
await page.evaluate(() => {
  const skip = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Lewati'));
  if (skip) skip.click();
});
await page.waitForFunction(() => !Array.from(document.querySelectorAll('button')).some((b) => b.textContent?.includes('Lewati')), { timeout: 60000 }).catch(() => {});
await page.evaluate(() => document.fonts.ready);
const info = await page.evaluate(() => ({
  title: document.title,
  heading: document.querySelector('h1')?.textContent,
  chapter: document.querySelector('article h2')?.textContent,
  chapterButtons: document.querySelectorAll('aside button').length,
  bodyChars: document.querySelector('article')?.innerText.length,
  hasPdfLink: Boolean(document.querySelector('a[href$=".pdf"]')),
  hasImage: Boolean(document.querySelector('article img')),
  callouts: Array.from(document.querySelectorAll('article aside')).map((a) => a.innerText),
}));
console.log(JSON.stringify(info, null, 2));
console.log('body:', (await page.evaluate(() => document.body.innerText)).slice(0, 1200));
console.log('buttons:', await page.evaluate(() => Array.from(document.querySelectorAll('button, a, [role="button"]')).map((b) => `${b.tagName}:${b.textContent?.trim()}`).filter((s) => s.length > 8).slice(0, 20)));
console.log('console errors:', errors.slice(0, 10));
await page.screenshot({ path: path.join(ROOT, 'src', 'preview-app.png') });

const chapterClicked = await page.evaluate(() => {
  const btn = Array.from(document.querySelectorAll('button')).find((b) => /lantai dan plafon/i.test(b.textContent || ''));
  if (btn) btn.click();
  return Boolean(btn);
});
console.log('chapter button found:', chapterClicked);
await page.waitForFunction(() => {
  const img = document.querySelector('article img');
  return Boolean(img && img.complete && img.naturalWidth > 0);
}, { timeout: 60000 }).catch(() => {});
const chapter2 = await page.evaluate(() => ({
  chapter: document.querySelector('article h2')?.textContent,
  imageSrc: document.querySelector('article img')?.getAttribute('src'),
  imageLoaded: document.querySelector('article img')?.complete,
}));
console.log('chapter 2:', JSON.stringify(chapter2));
await page.screenshot({ path: path.join(ROOT, 'src', 'preview-app-ch2.png') });
await browser.close();
