'use client';

import * as XLSX from 'xlsx';
import type { ImportPreviewRow, Trade, TradeInput } from '@tradelog/shared-types';
import { MARKET_CATEGORIES, SIDES } from '@tradelog/shared-types';
import { DEFAULT_INSTRUMENTS, resolveSpec } from '@tradelog/trading-engine';
import { guessMapping, type ColumnMapping, type ColumnKey } from '@tradelog/validation';
import { COLUMNS } from './columns';

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Record<string, (string | number | null)[][]>;
}

/** Step 1-2: read XLSX / XLS / CSV into worksheet matrices. */
export async function readWorkbook(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheets: ParsedWorkbook['sheets'] = {};
  workbook.SheetNames.forEach((name) => {
    const sheet = workbook.Sheets[name];
    if (!sheet) return;
    sheets[name] = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      defval: null,
      raw: false,
    });
  });
  return { sheetNames: workbook.SheetNames, sheets };
}

export function getHeaders(rows: (string | number | null)[][]): string[] {
  const first = rows[0] ?? [];
  return first.map((v) => String(v ?? '').trim());
}

export { guessMapping, COLUMNS };
export type { ColumnMapping, ColumnKey };

function cellValue(row: (string | number | null)[], index?: number): string {
  if (index === undefined) return '';
  const v = row[index];
  return v === null || v === undefined ? '' : String(v).trim();
}

export function parseNumber(value: string): number | null {
  if (!value) return null;
  const cleaned = value
    .replace(/[$€£¥,\s]/g, '')
    .replace(/^\((.*)\)$/, '-$1');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Accepts ISO, DD/MM/YYYY, MM/DD/YYYY and Excel serial dates. */
export function parseDate(value: string): Date | null {
  if (!value) return null;
  const serial = Number(value);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000) {
    return new Date(Math.round((serial - 25569) * 86400 * 1000));
  }
  const iso = /^\d{4}-\d{2}-\d{2}/.test(value) ? value : null;
  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  const parsed = iso
    ? new Date(iso)
    : dmy
      ? new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])))
      : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function timeOf(value: string): string {
  const m = value.match(/(\d{1,2}):(\d{2})/);
  if (!m) return '00:00';
  return `${m[1]!.padStart(2, '0')}:${m[2]}`;
}

function toIso(date: Date, time: string): string {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(date);
  d.setUTCHours(h ?? 0, m ?? 0, 0, 0);
  return d.toISOString();
}

function duplicateKey(raw: Record<string, string>): string {
  // Time is intentionally omitted: many broker exports only provide a date.
  // Numbers/dates are normalized so "1.0850" and 1.085 compare equal.
  const price = parseNumber(raw.entryPrice);
  const lot = parseNumber(raw.lotSize);
  const day = parseDate(raw.entryDate);
  return [
    raw.instrument,
    raw.side,
    day ? day.toISOString().slice(0, 10) : raw.entryDate,
    price ?? raw.entryPrice,
    lot ?? raw.lotSize,
  ]
    .join('|')
    .toLowerCase();
}

/** Steps 3-7: map, validate and flag duplicates. Nothing is written yet. */
export function buildPreview(
  rows: (string | number | null)[][],
  mapping: ColumnMapping,
  existingTrades: readonly Trade[],
): { mapped: Record<string, string>[]; previews: ImportPreviewRow[] } {
  const existing = new Set(
    existingTrades.map((t) =>
      [t.instrument, t.side, t.entryAt.slice(0, 10), t.entryPrice, t.lotSize]
        .join('|')
        .toLowerCase(),
    ),
  );
  const dataRows = rows.slice(1).filter((r) => r.some((c) => c !== null && String(c).trim() !== ''));
  const mapped: Record<string, string>[] = [];
  const previews: ImportPreviewRow[] = [];

  dataRows.forEach((row, idx) => {
    const raw: Record<string, string> = {};
    (Object.keys(mapping) as ColumnKey[]).forEach((key) => {
      raw[key] = cellValue(row, mapping[key]);
    });
    mapped.push(raw);
    const errors: ImportPreviewRow['errors'] = [];
    const require = (key: ColumnKey) => {
      if (!raw[key]) errors.push({ row: idx + 2, field: key, value: '', message: `${key} is required` });
    };
    (['instrument', 'side', 'entryDate', 'entryPrice', 'lotSize'] as ColumnKey[]).forEach(require);

    const instrument = raw.instrument?.toUpperCase() ?? '';
    if (
      instrument &&
      !DEFAULT_INSTRUMENTS.some((s) => s.symbol === instrument) &&
      !raw.marketCategory
    ) {
      errors.push({
        row: idx + 2,
        field: 'instrument',
        value: instrument,
        message: 'Custom instrument requires a Market Category (forex, xauusd or crypto)',
      });
    }
    if (raw.side && !SIDES.includes(raw.side.toLowerCase() as (typeof SIDES)[number])) {
      errors.push({ row: idx + 2, field: 'side', value: raw.side, message: 'Side must be buy or sell' });
    }
    if (raw.marketCategory && !MARKET_CATEGORIES.includes(raw.marketCategory as (typeof MARKET_CATEGORIES)[number])) {
      errors.push({ row: idx + 2, field: 'marketCategory', value: raw.marketCategory, message: 'Invalid market category' });
    }
    const entryDate = parseDate(raw.entryDate);
    if (!entryDate) errors.push({ row: idx + 2, field: 'entryDate', value: raw.entryDate, message: 'Invalid date' });
    for (const key of ['entryPrice', 'exitPrice', 'stopLoss', 'takeProfit', 'lotSize', 'commission', 'swap', 'fundingFee'] as ColumnKey[]) {
      if (raw[key] && parseNumber(raw[key]) === null) {
        errors.push({ row: idx + 2, field: key, value: raw[key], message: 'Must be a number' });
      }
    }
    if (parseNumber(raw.entryPrice) !== null && (parseNumber(raw.entryPrice) ?? 0) <= 0) {
      errors.push({ row: idx + 2, field: 'entryPrice', value: raw.entryPrice, message: 'Must be greater than zero' });
    }
    if (parseNumber(raw.lotSize) !== null && (parseNumber(raw.lotSize) ?? 0) <= 0) {
      errors.push({ row: idx + 2, field: 'lotSize', value: raw.lotSize, message: 'Must be greater than zero' });
    }
    const status = (raw.status || (raw.exitDate || raw.exitPrice ? 'closed' : 'open')).toLowerCase();
    if (!['open', 'closed', 'cancelled'].includes(status)) {
      errors.push({ row: idx + 2, field: 'status', value: raw.status, message: 'Invalid status' });
    }

    previews.push({
      row: idx + 2,
      valid: errors.length === 0,
      errors,
      isDuplicate: existing.has(duplicateKey(raw)),
      mapped: raw as unknown as Record<string, string | number | null>,
    });
  });
  return { mapped, previews };
}

/** Step 9: convert accepted preview rows (including unmapped fields) to TradeInput. */
export function previewToTradeInput(
  raw: Record<string, string>,
  accountId: string,
): TradeInput {
  const entryDate = parseDate(raw.entryDate) ?? new Date();
  const exitDate = raw.exitDate ? parseDate(raw.exitDate) : null;
  const instrument = raw.instrument.toUpperCase();
  const spec = resolveSpec(instrument);
  const status = (raw.status || (raw.exitDate || raw.exitPrice ? 'closed' : 'open')).toLowerCase() as TradeInput['status'];
  return {
    accountId,
    instrument,
    marketCategory: raw.marketCategory ? (raw.marketCategory as TradeInput['marketCategory']) : spec.category,
    side: raw.side.toLowerCase() as TradeInput['side'],
    timeframe: raw.timeframe || null,
    session: raw.session || null,
    entryAt: toIso(entryDate, raw.entryTime ? timeOf(raw.entryTime) : '00:00'),
    exitAt: exitDate ? toIso(exitDate, raw.exitTime ? timeOf(raw.exitTime) : '00:00') : null,
    entryPrice: parseNumber(raw.entryPrice) ?? 0,
    exitPrice: raw.exitPrice ? parseNumber(raw.exitPrice) : null,
    stopLoss: raw.stopLoss ? parseNumber(raw.stopLoss) : null,
    takeProfit: raw.takeProfit ? parseNumber(raw.takeProfit) : null,
    lotSize: parseNumber(raw.lotSize) ?? 0,
    quantity: null,
    contractSize: spec.contractSize,
    commission: parseNumber(raw.commission) ?? 0,
    swap: parseNumber(raw.swap) ?? 0,
    fundingFee: parseNumber(raw.fundingFee) ?? 0,
    strategy: raw.strategy || null,
    setup: raw.setup || null,
    entryReason: null,
    exitReason: null,
    marketCondition: raw.marketCondition ? (raw.marketCondition as TradeInput['marketCondition']) : null,
    emotionalCondition: raw.emotionalCondition ? (raw.emotionalCondition as TradeInput['emotionalCondition']) : null,
    mistakes: raw.mistakes ? raw.mistakes.split(/[|;]/).map((s) => s.trim()).filter(Boolean) : [],
    lessonsLearned: null,
    notes: raw.notes || null,
    tags: ['imported'],
    preTradeScreenshotUrl: null,
    postTradeScreenshotUrl: null,
    status,
  };
}

/** Step: downloadable import template. */
export function downloadTemplate(): void {
  const header = COLUMNS.map((c) => c.key);
  const example = [
    'EURUSD', 'forex', 'buy', '2026-01-15', '09:30', '2026-01-15', '10:15',
    1.0842, 1.0885, 1.0805, 1.0925, 0.5, 3, 0, 0, 'Breakout', 'Retest',
    'trending_up', 'focused', 'No stop loss', 'Example row — replace before importing', 'closed',
  ];
  const sheet = XLSX.utils.aoa_to_sheet([header, example]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, 'Trades');
  XLSX.writeFile(wb, 'le-jurnal-trading-import-template.xlsx');
}

export function exportPreviewCsv(previews: ImportPreviewRow[]): string {
  const header = ['Row', 'Status', 'Errors'];
  const lines = previews.map((p) =>
    [p.row, p.valid ? (p.isDuplicate ? 'duplicate' : 'valid') : 'invalid', p.errors.map((e) => e.message).join('; ')]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}
