/**
 * Bangun E-BOOK Support & Resistance menjadi PDF.
 *
 * Cover dan isi dirender dengan Chrome (HTML + CSS cetak), lalu digabung
 * dengan pdf-lib agar footer dan nomor halaman bisa dikontrol penuh.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'E-BOOK-Support-dan-Resistance.pdf');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const content = JSON.parse(fs.readFileSync(path.join(SRC, 'content.json'), 'utf8'));

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(text) {
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, '<span class="mono">$1</span>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return s;
}

function blockHtml(b) {
  switch (b.type) {
    case 'h3': return `<h3>${inline(b.text)}</h3>`;
    case 'p': return `<p>${inline(b.text)}</p>`;
    case 'list': return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`;
    case 'steps': return `<ol class="steps">${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ol>`;
    case 'quote': return `<blockquote>${inline(b.text)}</blockquote>`;
    case 'note': return `<aside class="callout note"><div class="callout-label">${esc(b.label)}</div><p>${inline(b.text)}</p></aside>`;
    case 'warning': return `<aside class="callout warning"><div class="callout-label">${esc(b.label)}</div><p>${inline(b.text)}</p></aside>`;
    case 'table': return `<table><thead><tr>${b.headers.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    default: return '';
  }
}

function insertFigure(blocks, figure, chapterNo) {
  if (!figure) return blocks;
  const out = [...blocks];
  const at = Math.min(figure.after ?? out.length, out.length);
  const num = String(chapterNo).padStart(2, '0');
  out.splice(at, 0, {
    type: 'figure',
    html: `<figure class="figure">
      <img src="charts/${esc(figure.file)}" alt="Contoh chart support dan resistance" />
      <figcaption><strong>${inline(figure.caption)}</strong><span>Data ilustrasi · TradingView Lightweight Charts</span></figcaption>
    </figure>`,
  });
  return out;
}

const COMMON_CSS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: Constantia, Georgia, 'Times New Roman', serif;
    font-size: 10.6pt;
    line-height: 1.62;
    color: #30343b;
    background: #ffffff;
  }
  .sheet { width: 210mm; height: 297mm; position: relative; overflow: hidden; }
`;

const COVER_CSS = `${COMMON_CSS}
  .cover {
    background: #14213d;
    color: #f4ede0;
    padding: 26mm 24mm;
    display: flex;
    flex-direction: column;
    font-family: Constantia, Georgia, serif;
  }
  .cover .eyebrow {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 9pt; letter-spacing: 0.34em; text-transform: uppercase;
    color: #c87046; font-weight: 600;
  }
  .cover .brand {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 9pt; letter-spacing: 0.24em; text-transform: uppercase;
    color: #a8b6cb; margin-top: 4mm;
  }
  .cover .spacer { flex: 1; }
  .cover .rule { width: 22mm; height: 1.4mm; background: #c87046; margin-bottom: 10mm; }
  .cover h1 {
    font-size: 47pt; line-height: 1.04; font-weight: 400;
    letter-spacing: -0.02em; margin: 0; color: #f4ede0;
  }
  .cover h1 em { font-style: italic; color: #e9d8c7; }
  .cover .sub {
    margin-top: 9mm; max-width: 128mm; font-size: 13pt;
    line-height: 1.55; color: #d9d3c7;
  }
  .cover .footer {
    margin-top: 14mm; padding-top: 6mm;
    border-top: 0.3mm solid rgba(244,237,224,0.22);
    display: flex; justify-content: space-between;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8.5pt; letter-spacing: 0.12em; color: #a8b6cb;
  }
  .cover .mark {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8pt; letter-spacing: 0.3em; color: #7f91b0; margin-top: 5mm;
  }
`;

const BOOK_CSS = `${COMMON_CSS}
  .content { padding: 24mm 20mm 22mm; }
  .toc { break-after: page; }
  .toc h2, .back h2 {
    font-size: 27pt; color: #14213d; font-weight: 400;
    margin: 0 0 4mm; letter-spacing: -0.015em;
  }
  .toc .kicker, .back .kicker {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    letter-spacing: 0.26em; text-transform: uppercase; color: #c87046;
    margin-bottom: 5mm; font-weight: 600;
  }
  .toc .intro { color: #5c626b; margin-bottom: 10mm; max-width: 140mm; }
  .toc ol { list-style: none; margin: 0; padding: 0; counter-reset: toc; }
  .toc li {
    border-bottom: 0.2mm solid #e5e0d5; padding: 3.6mm 0;
    display: flex; align-items: baseline; gap: 5mm;
  }
  .toc li .n {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 9pt;
    color: #c87046; letter-spacing: 0.08em; min-width: 12mm;
  }
  .toc li .t { font-size: 11.5pt; color: #14213d; flex: 1; }
  .toc li .m {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    color: #8a8f97; letter-spacing: 0.04em;
  }
  .chapter { break-before: page; }
  .chapter-head { margin-bottom: 8mm; }
  .chapter-head .num {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8.5pt;
    font-weight: 700; letter-spacing: 0.26em; color: #c87046;
    text-transform: uppercase;
  }
  .chapter-head h2 {
    font-size: 25pt; line-height: 1.18; font-weight: 400;
    color: #14213d; margin: 3mm 0 3mm; letter-spacing: -0.018em;
  }
  .chapter-head .deck {
    font-style: italic; color: #6b7078; font-size: 11.5pt;
    line-height: 1.5; margin: 0 0 4mm; max-width: 145mm;
  }
  .chapter-head .time {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    letter-spacing: 0.1em; color: #9a9ea5; text-transform: uppercase;
  }
  p { margin: 0 0 4.2mm; orphans: 3; widows: 3; }
  h3 {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5pt;
    font-weight: 700; color: #14213d; margin: 7mm 0 3mm;
    letter-spacing: 0.01em;
  }
  strong { font-weight: 700; color: #1b2b45; }
  em { font-style: italic; }
  .mono {
    font-family: Consolas, 'Courier New', monospace; font-size: 9.6pt;
    background: #f2efe9; padding: 0.3mm 1.2mm; color: #5a5148;
  }
  ul, ol.steps { margin: 0 0 5mm; padding-left: 6mm; }
  li { margin-bottom: 2.2mm; padding-left: 1mm; }
  ol.steps { counter-reset: step; list-style: none; padding-left: 0; }
  ol.steps li {
    position: relative; padding-left: 9mm; margin-bottom: 2.8mm; counter-increment: step;
  }
  ol.steps li::before {
    content: counter(step);
    position: absolute; left: 0; top: 0.2mm;
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    font-weight: 700; color: #ffffff; background: #c87046;
    width: 5.6mm; height: 5.6mm; border-radius: 50%;
    text-align: center; line-height: 5.6mm;
  }
  blockquote {
    margin: 6mm 0; padding: 3mm 0 3mm 6mm;
    border-left: 1.2mm solid #c87046;
    font-size: 13.5pt; font-style: italic; color: #14213d;
    line-height: 1.45; break-inside: avoid;
  }
  .callout {
    margin: 5mm 0; padding: 3.6mm 4.5mm;
    background: #f7f4ed; border-left: 0.9mm solid #c87046;
    break-inside: avoid;
  }
  .callout.warning { background: #fbf1ec; border-left-color: #b3543f; }
  .callout-label {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 7.6pt;
    font-weight: 700; letter-spacing: 0.2em; color: #a65532;
    text-transform: uppercase; margin-bottom: 1.6mm;
  }
  .callout p { margin: 0; font-size: 10.2pt; line-height: 1.55; }
  .figure { margin: 6mm 0 7mm; break-inside: avoid; }
  .figure img {
    width: 100%; display: block; border: 0.2mm solid #e5e0d5;
  }
  .figure figcaption {
    margin-top: 2.4mm; font-size: 8.6pt; color: #5f646c;
    line-height: 1.4; display: block;
  }
  .figure figcaption strong { font-weight: 600; color: #3c424a; }
  .figure figcaption span {
    display: block; text-align: right; margin-top: 1mm;
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 7pt;
    color: #9a9ea5;
  }
  table {
    width: 100%; border-collapse: collapse; margin: 5mm 0 6mm;
    font-size: 9.4pt; break-inside: avoid;
  }
  th {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    text-transform: uppercase; letter-spacing: 0.09em;
    text-align: left; color: #f4ede0; background: #14213d;
    padding: 2.4mm 3mm; font-weight: 600;
  }
  td { padding: 2.4mm 3mm; border-bottom: 0.2mm solid #e5e0d5; vertical-align: top; }
  tr:nth-child(even) td { background: #faf8f3; }
  .takeaways {
    margin-top: 8mm; padding: 4mm 5mm; background: #14213d;
    break-inside: avoid;
  }
  .takeaways .label {
    font-family: 'Segoe UI', Arial, sans-serif; font-size: 8pt;
    font-weight: 700; letter-spacing: 0.22em; color: #c87046;
    text-transform: uppercase; margin-bottom: 2.4mm;
  }
  .takeaways ul { margin: 0; padding-left: 5mm; }
  .takeaways li { color: #e9e3d6; font-size: 9.8pt; margin-bottom: 1.6mm; }
  .back { break-before: page; }
  .back .entry {
    border-bottom: 0.2mm solid #e5e0d5; padding: 2.6mm 0;
    display: flex; gap: 4mm; font-size: 9.4pt;
  }
  .back .entry .term { min-width: 38mm; color: #14213d; font-weight: 700; }
  .back .entry .meaning { color: #5f646c; flex: 1; }
  .back .source { margin-bottom: 3.4mm; font-size: 9pt; }
  .back .source a { color: #14213d; text-decoration: none; font-weight: 600; }
  .back .source .url {
    font-family: Consolas, monospace; font-size: 7.4pt; color: #a65532;
    display: block; word-break: break-all; margin-top: 0.5mm;
  }
  .back .source .note { color: #6b7078; font-size: 8.6pt; margin-top: 0.8mm; }
  .closing {
    margin-top: 12mm; padding-top: 5mm; border-top: 0.3mm solid #14213d;
    font-style: italic; color: #6b7078; font-size: 10pt;
  }
`;

function renderToc() {
  const rows = content.chapters.map((c) => `
    <li><span class="n">${c.id}</span><span class="t">${esc(c.title)}</span><span class="m">${c.minutes} MENIT</span></li>`).join('');
  return `<section class="toc">
    <div class="kicker">Isi buku</div>
    <h2>Daftar Isi</h2>
    <p class="intro">Baca satu bab per hari. Setiap bab berdiri sendiri, jadi Anda bisa mulai dari mana saja — tapi kalau Anda baru pertama kali membuka chart, mulailah dari bab 1.</p>
    <ol>${rows}</ol>
    <div class="closing">Semua chart dalam buku ini memakai data ilustrasi yang dibuat khusus untuk contoh. Tidak ada angka yang diambil dari pasar live.</div>
  </section>`;
}

function renderChapter(c) {
  const blocks = insertFigure(c.blocks, c.figure, Number(c.id));
  const body = blocks.map((b) => (b.html ?? blockHtml(b))).join('\n');
  const takeaways = c.takeaways.map((t) => `<li>${inline(t)}</li>`).join('');
  return `<section class="chapter">
    <div class="chapter-head">
      <div class="num">Bab ${c.id}</div>
      <h2>${inline(c.title)}</h2>
      <p class="deck">${inline(c.deck)}</p>
      <div class="time">${c.minutes} menit baca · Level pemula</div>
    </div>
    ${body}
    <div class="takeaways"><div class="label">Yang perlu diingat</div><ul>${takeaways}</ul></div>
  </section>`;
}

function renderBackMatter() {
  const glossary = content.glossary.map((g) => `
    <div class="entry"><span class="term">${esc(g.term)}</span><span class="meaning">${inline(g.meaning)}</span></div>`).join('');
  const sources = content.sources.map((s) => `
    <div class="source"><a href="${esc(s.url)}">${esc(s.name)}</a><span class="url">${esc(s.url)}</span><div class="note">${esc(s.note)}</div></div>`).join('');
  return `<section class="back">
    <div class="kicker">Lampiran A</div>
    <h2>Glosarium</h2>
    ${glossary}
  </section>
  <section class="back">
    <div class="kicker">Lampiran B</div>
    <h2>Daftar Sumber</h2>
    <p style="color:#6b7078;margin-bottom:6mm">Materi dalam buku ini dirangkum dari sumber-sumber berikut. Dunia trading tidak memiliki satu versi kebenaran; membaca beberapa sudut pandang membantu Anda memilih mana yang masuk akal untuk cara kerja Anda.</p>
    ${sources}
    <div class="closing">Catatan: buku ini untuk tujuan edukasi, bukan nasihat investasi. Tidak ada strategi yang menjamin keuntungan. Selalu uji dengan akun demo sebelum memakai uang sungguhan.</div>
  </section>`;
}

function coverHtml() {
  const { meta } = content;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${COVER_CSS}</style></head><body>
  <div class="sheet cover">
    <div class="eyebrow">E-BOOK · Edukasi Trading</div>
    <div class="brand">${esc(meta.brand)}</div>
    <div class="spacer"></div>
    <div class="rule"></div>
    <h1>Support <em>&amp;</em><br/>Resistance</h1>
    <div class="sub">${esc(meta.subtitle)}</div>
    <div class="footer"><span>${esc(meta.edition)}</span><span>${esc(meta.author)}</span></div>
    <div class="mark">TRADE SMART · TRACK EVERYTHING · IMPROVE CONSISTENTLY</div>
  </div></body></html>`;
}

function bookHtml() {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${BOOK_CSS}</style></head><body>
  <div class="content">
    ${renderToc()}
    ${content.chapters.map(renderChapter).join('\n')}
    ${renderBackMatter()}
  </div></body></html>`;
}

async function pdfFromHtml(browser, html, file) {
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
  await page.goto(`file:///${file.replace(/\\/g, '/')}`, { waitUntil: 'networkidle0' });
  // Tunggu gambar selesai dimuat sebelum cetak.
  await page.evaluate(async () => {
    const imgs = Array.from(document.images);
    await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => {
      img.onload = r; img.onerror = r;
    }))));
  });
  await page.emulateMediaType('print');
  const buffer = await page.pdf({
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  await page.close();
  return buffer;
}

async function finalize(coverBuffer, bodyBuffer) {
  const cover = await PDFDocument.load(coverBuffer);
  const body = await PDFDocument.load(bodyBuffer);
  const doc = await PDFDocument.create();
  const [coverPage] = await doc.copyPages(cover, [0]);
  doc.addPage(coverPage);
  const bodyPages = await doc.copyPages(body, body.getPageIndices());
  bodyPages.forEach((p) => doc.addPage(p));

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.078, 0.129, 0.239);
  const rust = rgb(0.784, 0.439, 0.275);
  const gray = rgb(0.60, 0.62, 0.65);
  const W = 595.28;
  const H = 841.89;
  const LEFT = 56.7;
  const RIGHT = W - 56.7;

  for (let i = 1; i < doc.getPageCount(); i++) {
    const page = doc.getPage(i);
    page.drawText('SUPPORT & RESISTANCE', { x: LEFT, y: H - 42, size: 7.5, font: bold, color: gray });
    const brand = 'LE JURNAL TRADING';
    page.drawText(brand, { x: RIGHT - bold.widthOfTextAtSize(brand, 7.5), y: H - 42, size: 7.5, font: bold, color: rust });
    page.drawLine({ start: { x: LEFT, y: H - 50 }, end: { x: RIGHT, y: H - 50 }, thickness: 0.5, color: rgb(0.90, 0.88, 0.84) });
    page.drawLine({ start: { x: LEFT, y: 46 }, end: { x: RIGHT, y: 46 }, thickness: 0.5, color: rgb(0.90, 0.88, 0.84) });
    page.drawText('Edisi Pertama · 2026', { x: LEFT, y: 31, size: 7.5, font: regular, color: gray });
    const num = String(i + 1);
    page.drawText(num, { x: RIGHT - regular.widthOfTextAtSize(num, 8), y: 31, size: 8, font: regular, color: navy });
  }
  await fs.promises.writeFile(OUT, await doc.save());
}

async function main() {
  const coverFile = path.join(SRC, 'cover.html');
  const bookFile = path.join(SRC, 'ebook.html');
  fs.writeFileSync(coverFile, coverHtml(), 'utf8');
  fs.writeFileSync(bookFile, bookHtml(), 'utf8');

  if (!fs.existsSync(CHROME)) throw new Error(`Chrome tidak ditemukan: ${CHROME}`);
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    timeout: 120000,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const coverBuffer = await pdfFromHtml(browser, coverHtml(), coverFile);
    const bodyBuffer = await pdfFromHtml(browser, bookHtml(), bookFile);
    await finalize(coverBuffer, bodyBuffer);
  } finally {
    await browser.close();
  }
  const stats = fs.statSync(OUT);
  process.stdout.write(`PDF selesai: ${OUT} (${(stats.size / 1024 / 1024).toFixed(2)} MB)\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
