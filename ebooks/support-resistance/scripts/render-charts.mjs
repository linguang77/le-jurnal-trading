/**
 * Render contoh chart Support & Resistance ke PNG.
 *
 * Memakai TradingView Lightweight Charts (v4) untuk candles, lalu overlay SVG
 * untuk zona, garis, trendline, dan penanda entry. Hasilnya terlihat seperti
 * chart trading sungguhan — bukan diagram generik.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { SCENARIOS, candlesFor, timeAt } from './chart-data.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'src', 'charts');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const STANDALONE = path.join(
  ROOT, '.tooling', 'node_modules', 'lightweight-charts', 'dist',
  'lightweight-charts.standalone.production.js',
);

const PALETTE = {
  support: { line: '#2e7d5b', fill: 'rgba(46,125,91,0.10)' },
  resistance: { line: '#b3543f', fill: 'rgba(179,84,63,0.10)' },
  stop: { line: '#b3543f', fill: 'transparent' },
  thin: { line: '#8d98a5', fill: 'transparent' },
  weak: { line: '#8d98a5', fill: 'transparent' },
  mess: { line: '#9aa3ad', fill: 'transparent' },
  round: { line: '#c87046', fill: 'transparent' },
  trend: { line: '#14213d', fill: 'transparent' },
};

function prepareOverlays(scenario, candles) {
  return scenario.overlays.map((o) => {
    const base = { ...o };
    if (o.t !== undefined) base.time = timeAt(candles, o.t);
    if (o.t1 !== undefined) base.time1 = timeAt(candles, o.t1);
    if (o.t2 !== undefined) base.time2 = timeAt(candles, o.t2);
    if (o.type === 'zone' || o.type === 'level') {
      const p = PALETTE[o.kind] ?? PALETTE.support;
      base.color = p.line;
      base.fill = p.fill;
      base.dash = o.type === 'zone' || o.style === 'dashed' ? '6 5' : '0';
    }
    if (o.type === 'trend') base.color = PALETTE.trend.line;
    return base;
  });
}

const PAGE_HTML = `<!doctype html><html><head><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;background:#ffffff;}
  #stage{position:relative;width:1100px;height:470px;background:#ffffff;overflow:hidden;}
  #chart{position:absolute;inset:0;z-index:1;}
  #overlay{position:absolute;inset:0;z-index:5;pointer-events:none;font-family:'Segoe UI',Arial,sans-serif;}
</style></head><body>
<div id="stage"><div id="chart"></div><svg id="overlay" width="1100" height="470"></svg></div>
</body></html>`;

async function renderOne(browser, scenario) {
  const candles = candlesFor(scenario);
  const overlays = prepareOverlays(scenario, candles);
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 470, deviceScaleFactor: 2 });
  await page.setContent(PAGE_HTML, { waitUntil: 'load' });
  await page.addScriptTag({ content: fs.readFileSync(STANDALONE, 'utf8') });

  await page.evaluate((payload) => {
    const chart = LightweightCharts.createChart(document.getElementById('chart'), {
      width: 1100,
      height: 470,
      layout: {
        background: { type: 'solid', color: '#ffffff' },
        textColor: '#7b7469',
        fontFamily: 'Segoe UI, Arial, sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: { vertLines: { color: '#f2eee6' }, horzLines: { color: '#f2eee6' } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.14, bottom: 0.14 } },
      timeScale: {
        borderVisible: false,
        rightOffset: 2,
        barSpacing: 9.2,
        timeVisible: false,
      },
      crosshair: {
        vertLine: { visible: false, labelVisible: false },
        horzLine: { visible: false, labelVisible: false },
      },
      handleScroll: false,
      handleScale: false,
    });
    const series = chart.addCandlestickSeries({
      upColor: '#2e7d5b',
      downColor: '#b3543f',
      borderUpColor: '#2e7d5b',
      borderDownColor: '#b3543f',
      wickUpColor: '#2e7d5b',
      wickDownColor: '#b3543f',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    series.setData(payload.candles);
    chart.timeScale().fitContent();
    window.__chart = chart;
    window.__series = series;
  }, { candles });

  await new Promise((r) => setTimeout(r, 250));

  await page.evaluate((payload) => {
    const chart = window.__chart;
    const series = window.__series;
    const ts = chart.timeScale();
    const W = 1100;
    const H = 470;
    const svg = document.getElementById('overlay');
    const y = (price) => series.priceToCoordinate(price);
    const x = (time) => ts.timeToCoordinate(time);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
    const pill = (tx, ty, text, color, anchor = 'start') => {
      const w = Math.max(34, text.length * 6.4 + 14);
      const bx = anchor === 'end' ? tx - w : tx;
      return `<rect x="${bx}" y="${ty - 11}" width="${w}" height="20" rx="3" fill="#ffffff" fill-opacity="0.93" stroke="${color}" stroke-opacity="0.32"/>
      <text x="${bx + 7}" y="${ty + 3}" font-size="10" font-weight="600" letter-spacing="0.7" fill="${color}">${esc(text)}</text>`;
    };
    let s = '';

    s += `<text x="16" y="20" font-size="10" font-weight="600" letter-spacing="1.6" fill="#8d867a">${esc(payload.instrument.toUpperCase())}  ·  ${esc(payload.timeframe.toUpperCase())}</text>`;
    s += `<text x="${W - 72}" y="20" text-anchor="end" font-size="9" letter-spacing="1.5" fill="#b3ac9f">LE JURNAL TRADING</text>`;

    for (const o of payload.overlays) {
      if (o.type === 'zone') {
        const top = y(o.hi);
        const bottom = y(o.lo);
        if (top == null || bottom == null) continue;
        const h = Math.max(2, bottom - top);
        s += `<rect x="0" y="${top}" width="${W - 62}" height="${h}" fill="${o.fill}"/>`;
        s += `<line x1="0" y1="${top}" x2="${W - 62}" y2="${top}" stroke="${o.color}" stroke-width="1" stroke-dasharray="6 5" stroke-opacity="0.7"/>`;
        s += `<line x1="0" y1="${bottom}" x2="${W - 62}" y2="${bottom}" stroke="${o.color}" stroke-width="1" stroke-dasharray="6 5" stroke-opacity="0.7"/>`;
        s += pill(W - 72, top + h / 2 + 3, o.label, o.color, 'end');
      } else if (o.type === 'level') {
        const py = y(o.price);
        if (py == null) continue;
        s += `<line x1="0" y1="${py}" x2="${W - 62}" y2="${py}" stroke="${o.color}" stroke-width="${o.kind === 'mess' ? 1 : 1.4}" stroke-dasharray="${o.dash === '0' ? '' : o.dash}" stroke-opacity="${o.kind === 'mess' ? 0.35 : 0.85}"/>`;
        if (o.label) s += pill(W - 72, py + 3, o.label, o.color, 'end');
      } else if (o.type === 'trend') {
        const x1 = x(o.time1);
        const x2 = x(o.time2);
        const y1 = y(o.price1);
        const y2 = y(o.price2);
        if ([x1, x2, y1, y2].some((v) => v == null)) continue;
        s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.color}" stroke-width="2" stroke-opacity="0.8"/>`;
        s += pill(Math.min(x1 + 8, W - 240), y1 - 6, o.label, o.color);
      } else if (o.type === 'arrow') {
        const ax = x(o.time);
        const ay = y(o.price);
        if (ax == null || ay == null) continue;
        const up = o.direction === 'up';
        const tipY = up ? ay - 16 : ay + 16;
        const baseY = up ? ay - 2 : ay + 2;
        const d = `M ${ax} ${tipY} L ${ax - 6} ${baseY} L ${ax + 6} ${baseY} Z`;
        s += `<path d="${d}" fill="${o.color}"/>`;
        s += pill(Math.min(ax + 10, W - 200), up ? tipY - 6 : tipY + 18, o.label, o.color);
      } else if (o.type === 'note') {
        const nx = x(o.time);
        const ny = y(o.price);
        if (nx == null || ny == null) continue;
        const tx = Math.max(10, Math.min(nx - 10, W - 260));
        const ty = ny + (o.dy ?? -14);
        const tw = o.text.length * 5.7 + 10;
        s += `<rect x="${tx - 5}" y="${ty - 12}" width="${tw}" height="18" rx="3" fill="#ffffff" fill-opacity="0.88"/>`;
        s += `<text x="${tx}" y="${ty}" font-size="10.5" font-weight="500" fill="#4a5561">${esc(o.text)}</text>`;
      }
    }
    svg.innerHTML = s;
  }, {
    overlays,
    instrument: scenario.instrument,
    timeframe: scenario.timeframe,
  });

  await page.screenshot({
    path: path.join(OUT, `${scenario.id}.png`),
    clip: { x: 0, y: 0, width: 1100, height: 470 },
    omitBackground: false,
  });
  await page.close();
  process.stdout.write(`  ✓ ${scenario.id}.png\n`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(CHROME)) throw new Error(`Chrome tidak ditemukan: ${CHROME}`);
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    timeout: 120000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=2'],
  });
  try {
    for (const scenario of SCENARIOS) await renderOne(browser, scenario);
  } finally {
    await browser.close();
  }
  process.stdout.write(`Selesai: ${SCENARIOS.length} chart di ${OUT}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
