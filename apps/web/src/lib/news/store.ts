/**
 * Client-side store for berita/thesis milik pengguna sendiri.
 * Data disimpan di browser (localStorage), TIDAK pernah dibuat-buat atau
 * diambil dari sumber eksternal secara otomatis.
 */

export type NewsItem = {
  id: string;
  title: string;
  source: string;
  url?: string;
  publishedAt: string;
  summary?: string;
};

const STORAGE_KEY = 'lejurnal_news_items';

/** localStorage bisa diblokir (SSR, sandbox, mode privat); perlakukan sebagai opsional. */
function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Hanya terima URL kosong atau http/https — tolak javascript:, data:, dll. */
function safeUrl(value: unknown): string | undefined {
  const text = cleanText(value);
  if (!text) return undefined;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/** Kembalikan ISO string hanya untuk tanggal yang benar-benar valid. */
function validDate(value: unknown): string | undefined {
  const text = cleanText(value);
  if (!text) return undefined;
  const timestamp = Date.parse(text);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function isNewsItem(value: unknown): value is NewsItem {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    cleanText(record.id).length > 0 &&
    cleanText(record.title).length > 0 &&
    cleanText(record.source).length > 0 &&
    validDate(record.publishedAt) !== undefined
  );
}

function normalizeItem(value: unknown): NewsItem | null {
  if (!isNewsItem(value)) return null;
  const record = value as Record<string, unknown>;
  const publishedAt = validDate(record.publishedAt);
  if (!publishedAt) return null;
  const url = safeUrl(record.url);
  const summary = cleanText(record.summary);
  return {
    id: cleanText(record.id),
    title: cleanText(record.title),
    source: cleanText(record.source),
    publishedAt,
    ...(url ? { url } : {}),
    ...(summary ? { summary } : {}),
  };
}

function createId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `news-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function persist(items: NewsItem[]): NewsItem[] {
  const storage = getStorage();
  if (!storage) return items;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Penyimpanan penuh atau diblokir: state tetap berlaku untuk sesi ini.
  }
  return items;
}

/** Muat berita pengguna; array kosong bila belum ada atau data rusak. */
export function loadNews(): NewsItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeItem)
      .filter((item): item is NewsItem => item !== null)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  } catch {
    return [];
  }
}

/** Tambah satu berita dan kembalikan daftar terbaru (diurutkan oleh tanggal). */
export function addNews(item: Omit<NewsItem, 'id'>): NewsItem[] {
  const title = cleanText(item.title);
  const source = cleanText(item.source);
  if (!title || !source) return loadNews();

  const publishedAt = validDate(item.publishedAt) ?? new Date().toISOString();
  const url = safeUrl(item.url);
  const summary = cleanText(item.summary);
  const created: NewsItem = {
    id: createId(),
    title,
    source,
    publishedAt,
    ...(url ? { url } : {}),
    ...(summary ? { summary } : {}),
  };
  return persist([created, ...loadNews()]);
}

/** Hapus berita berdasarkan id dan kembalikan daftar terbaru. */
export function removeNews(id: string): NewsItem[] {
  return persist(loadNews().filter((item) => item.id !== id));
}
