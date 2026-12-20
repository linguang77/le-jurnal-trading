/** Shared server-side access to the public Forex Factory community calendar. */

const FEED_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';

export interface FfEvent {
  id: string;
  title: string;
  country: string;
  date: string;
  impact: 'High' | 'Medium' | 'Low' | 'Holiday' | 'Unknown';
  forecast: string;
  previous: string;
}

interface RawEvent {
  title?: unknown;
  country?: unknown;
  date?: unknown;
  impact?: unknown;
  forecast?: unknown;
  previous?: unknown;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : value == null ? '' : String(value);

function normalize(raw: RawEvent, index: number): FfEvent | null {
  const title = text(raw.title);
  const date = text(raw.date);
  if (!title || !date || Number.isNaN(Date.parse(date))) return null;
  const impact = text(raw.impact);
  return {
    id: `${Date.parse(date)}-${index}-${title.slice(0, 12).replace(/\s+/g, '_')}`,
    title,
    country: text(raw.country) || '—',
    date: new Date(date).toISOString(),
    impact: impact === 'High' || impact === 'Medium' || impact === 'Low' || impact === 'Holiday' ? impact : 'Unknown',
    forecast: text(raw.forecast),
    previous: text(raw.previous),
  };
}

export async function fetchFfEvents(): Promise<FfEvent[]> {
  const response = await fetch(FEED_URL, {
    headers: { 'User-Agent': 'LE-JURNAL-TRADING/2.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error(`Forex Factory mirror returned HTTP ${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) throw new Error('Unexpected calendar payload');
  return (body as RawEvent[])
    .map((row, index) => normalize(row ?? {}, index))
    .filter((item): item is FfEvent => item !== null)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export const FF_SOURCE_URL = FEED_URL;
