/**
 * Data ilustrasi untuk chart E-BOOK Support & Resistance.
 *
 * Semua harga DIHASILKAN (sintetis, deterministik) — bukan data pasar sungguhan.
 * Tujuannya: contoh visual yang rapi dan mudah dibaca, tanpa bergantung pada
 * koneksi data broker atau api key. Pola harga dirancang menyerupai perilaku
 * harga asli (swing high/low, rejection wick, breakout, retest).
 *
 * Chart dirender dengan TradingView Lightweight Charts (lihat vendor/
 * lightweight-charts) supaya tampil seperti chart trading sungguhan.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(anchors, n) {
  const pts = anchors;
  const out = [];
  for (let i = 0; i < n; i++) {
    let k = 0;
    while (k < pts.length - 2 && i > pts[k + 1][0]) k++;
    const p0 = pts[Math.max(0, k - 1)];
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const p3 = pts[Math.min(pts.length - 1, k + 2)];
    const span = Math.max(1, p2[0] - p1[0]);
    const t = Math.max(0, Math.min(1, (i - p1[0]) / span));
    const t2 = t * t;
    const t3 = t2 * t;
    out.push(
      0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    );
  }
  return out;
}

function businessDays(start, n) {
  const d = new Date(`${start}T00:00:00Z`);
  const out = [];
  while (out.length < n) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Bangun candle OHLC dari anchor harga + noise deterministik. */
export function buildCandles({ seed, anchors, bars, start = '2024-01-02', noise = 0.0011, wick = 0.0013 }) {
  const rnd = mulberry32(seed);
  const path = catmullRom(anchors, bars);
  const times = businessDays(start, bars);
  const candles = [];
  let prevClose = path[0];

  for (let i = 0; i < bars; i++) {
    const center = path[i];
    const close = center + (rnd() * 2 - 1) * center * noise;
    const open = prevClose + (rnd() * 2 - 1) * center * noise * 0.35;
    const high = Math.max(open, close) + rnd() * center * wick;
    const low = Math.min(open, close) - rnd() * center * wick;
    candles.push({
      time: times[i],
      open: Number(open.toFixed(5)),
      high: Number(high.toFixed(5)),
      low: Number(low.toFixed(5)),
      close: Number(close.toFixed(5)),
    });
    prevClose = close;
  }
  return candles;
}

const zone = (kind, lo, hi, label) => ({ type: 'zone', kind, lo, hi, label });
const level = (kind, price, label, style = 'dashed') => ({ type: 'level', kind, price, label, style });
const trend = (t1, p1, t2, p2, label, kind = 'trend') => ({ type: 'trend', t1, p1, t2, p2, label, kind });
const arrow = (t, price, direction, label, color) => ({ type: 'arrow', t, price, direction, label, color });
const note = (t, price, text, dy = -14) => ({ type: 'note', t, price, text, dy });

/**
 * Setiap skenario: metadata + candle + overlay (zona, garis, trendline, arrow).
 * `t` pada overlay adalah index bar (0-based) — diterjemahkan ke waktu oleh renderer.
 */
export const SCENARIOS = [
  {
    id: '01-lantai-plafon',
    instrument: 'EUR/USD',
    timeframe: '4 jam',
    bars: 88,
    anchors: [
      [0, 1.0845], [10, 1.0915], [20, 1.0805], [30, 1.0910], [40, 1.0808],
      [50, 1.0905], [60, 1.0812], [70, 1.0898], [80, 1.0815], [87, 1.0855],
    ],
    overlays: [
      zone('support', 1.0800, 1.0822, 'SUPPORT'),
      zone('resistance', 1.0896, 1.0920, 'RESISTANCE'),
      note(6, 1.0900, 'Harga berhenti naik di sini', -18),
      note(22, 1.0810, 'Harga berhenti turun di sini', 26),
    ],
  },
  {
    id: '02-jejak-keputusan',
    instrument: 'EUR/USD',
    timeframe: 'Harian',
    bars: 92,
    anchors: [
      [0, 1.0980], [12, 1.0830], [24, 1.0860], [36, 1.0820], [48, 1.0880],
      [60, 1.0818], [72, 1.0900], [84, 1.0825], [91, 1.0920],
    ],
    overlays: [
      level('support', 1.0815, '1.0815 — disentuh 4×'),
      note(13, 1.0815, 'Pembeli masuk lagi', 30),
      note(37, 1.0815, 'dan lagi', 30),
      note(61, 1.0815, 'dan lagi', 30),
      note(85, 1.0815, 'ke-4 kalinya', 30),
    ],
  },
  {
    id: '03-zona-vs-garis',
    instrument: 'GBP/USD',
    timeframe: '4 jam',
    bars: 86,
    anchors: [
      [0, 1.2705], [12, 1.2645], [24, 1.2675], [36, 1.2638], [48, 1.2680],
      [60, 1.2642], [72, 1.2670], [85, 1.2655],
    ],
    overlays: [
      zone('support', 1.2635, 1.2662, 'ZONA SUPPORT'),
      level('thin', 1.2650, 'garis tunggal (terlalu presisi)'),
      note(38, 1.2638, 'Wick tembus garis, tapi masih di dalam zona', 34),
    ],
  },
  {
    id: '04-kuat-vs-lemah',
    instrument: 'EUR/USD',
    timeframe: '4 jam',
    bars: 96,
    anchors: [
      [0, 1.0920], [10, 1.0820], [19, 1.0875], [28, 1.0818], [37, 1.0880],
      [46, 1.0822], [55, 1.0890], [64, 1.0819], [73, 1.0870], [82, 1.0821],
      [95, 1.0860],
    ],
    overlays: [
      zone('support', 1.0812, 1.0830, 'KUAT — 5 sentuhan'),
      level('weak', 1.0880, 'LEMAH — 1 sentuhan'),
      note(30, 1.0820, 'Reaksi cepat, wick panjang', 32),
      note(57, 1.0880, 'Tidak ada follow-through', -20),
    ],
  },
  {
    id: '05-role-reversal',
    instrument: 'EUR/USD',
    timeframe: 'Harian',
    bars: 100,
    anchors: [
      [0, 1.0780], [12, 1.0940], [24, 1.0790], [34, 1.0935], [44, 1.0800],
      [54, 1.0945], [64, 1.1000], [72, 1.0960], [80, 1.1005], [88, 1.0955], [99, 1.1010],
    ],
    overlays: [
      zone('support', 1.0775, 1.0805, 'SUPPORT lama'),
      zone('resistance', 1.0930, 1.0950, 'RESISTANCE lama'),
      note(56, 1.0940, 'DITEMBUS → jadi support', -22),
      note(82, 1.0940, 'Kini jadi support (flip)', 28),
      note(46, 1.0800, 'DITEMBUS → jadi resistance', 30),
    ],
  },
  {
    id: '06-bounce',
    instrument: 'EUR/USD',
    timeframe: '4 jam',
    bars: 88,
    anchors: [
      [0, 1.0900], [12, 1.0830], [24, 1.0812], [34, 1.0880], [44, 1.0835],
      [54, 1.0815], [64, 1.0870], [74, 1.0818], [82, 1.0875], [87, 1.0890],
    ],
    overlays: [
      zone('support', 1.0808, 1.0826, 'ZONA SUPPORT'),
      zone('resistance', 1.0885, 1.0905, 'TARGET'),
      arrow(56, 1.0815, 'up', 'BELI', '#2e7d5b'),
      level('stop', 1.0790, 'STOP 1.0790'),
      note(56, 1.0815, 'Lilin hijau menutup dari zona', 46),
    ],
  },
  {
    id: '07-breakout',
    instrument: 'GBP/USD',
    timeframe: '4 jam',
    bars: 92,
    anchors: [
      [0, 1.2600], [12, 1.2665], [24, 1.2605], [36, 1.2670], [48, 1.2610],
      [58, 1.2665], [68, 1.2725], [76, 1.2690], [84, 1.2760], [91, 1.2800],
    ],
    overlays: [
      zone('resistance', 1.2655, 1.2675, 'RESISTANCE'),
      arrow(69, 1.2700, 'up', 'BELI breakout', '#2e7d5b'),
      level('stop', 1.2640, 'STOP di dalam zona'),
      note(68, 1.2700, 'Penutupan lilin di atas zona', -24),
    ],
  },
  {
    id: '08-retest',
    instrument: 'EUR/USD',
    timeframe: '1 jam',
    bars: 96,
    anchors: [
      [0, 1.0840], [12, 1.0890], [24, 1.0845], [36, 1.0895], [46, 1.0930],
      [56, 1.0890], [64, 1.0915], [72, 1.0888], [80, 1.0925], [88, 1.0960], [95, 1.0980],
    ],
    overlays: [
      zone('support', 1.0885, 1.0900, 'OLD RESISTANCE → SUPPORT'),
      arrow(73, 1.0890, 'up', 'BELI retest', '#2e7d5b'),
      level('stop', 1.0872, 'STOP'),
      note(73, 1.0890, 'Sentuh sekali, lalu naik lagi', 34),
    ],
  },
  {
    id: '09-trendline',
    instrument: 'XAU/USD',
    timeframe: '4 jam',
    bars: 92,
    anchors: [
      [0, 2320], [12, 2350], [22, 2332], [34, 2365], [44, 2345],
      [56, 2380], [66, 2360], [78, 2395], [88, 2378], [91, 2405],
    ],
    overlays: [
      trend(12, 2342, 88, 2378, 'TRENDLINE SUPPORT'),
      note(22, 2332, 'Higher low #1', 30),
      note(44, 2345, 'Higher low #2', 30),
      note(66, 2360, 'Higher low #3', 30),
    ],
  },
  {
    id: '10-confluence',
    instrument: 'EUR/USD',
    timeframe: 'Harian',
    bars: 96,
    anchors: [
      [0, 1.0880], [12, 1.0960], [22, 1.1005], [32, 1.0940], [42, 1.0995],
      [52, 1.0915], [62, 1.0990], [72, 1.0930], [82, 1.0985], [95, 1.1040],
    ],
    overlays: [
      zone('resistance', 1.0990, 1.1010, '1.1000 + fibo 50% + old high'),
      level('round', 1.1000, 'ANGKA BULAT 1.1000'),
      note(52, 1.0915, 'Fibo 38.2%', -18),
      note(72, 1.0930, 'Fibo 61.8%', -18),
    ],
  },
  {
    id: '11-spaghetti',
    instrument: 'EUR/USD',
    timeframe: '4 jam',
    bars: 80,
    anchors: [
      [0, 1.0860], [12, 1.0810], [24, 1.0890], [36, 1.0820], [48, 1.0880],
      [60, 1.0830], [72, 1.0870], [79, 1.0840],
    ],
    overlays: [
      level('mess', 1.0795, ''), level('mess', 1.0810, ''), level('mess', 1.0825, ''),
      level('mess', 1.0840, ''), level('mess', 1.0855, ''), level('mess', 1.0870, ''),
      level('mess', 1.0885, ''), level('mess', 1.0900, ''),
      note(40, 1.0950, 'Terlalu banyak garis → tidak ada yang jelas', -20),
    ],
  },
];

export function candlesFor(scenario) {
  const seed = scenario.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  return buildCandles({
    seed,
    anchors: scenario.anchors,
    bars: scenario.bars,
    start: scenario.instrument === 'XAU/USD' ? '2024-03-04' : '2024-01-02',
    noise: scenario.instrument === 'XAU/USD' ? 0.0008 : 0.0011,
    wick: scenario.instrument === 'XAU/USD' ? 0.0010 : 0.0013,
  });
}

/** Index bar -> string waktu yang dipakai lightweight-charts. */
export function timeAt(candles, index) {
  const i = Math.max(0, Math.min(candles.length - 1, Math.round(index)));
  return candles[i].time;
}
