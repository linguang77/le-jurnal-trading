import { z } from 'zod';

export const COLUMN_KEYS = [
  'instrument',
  'marketCategory',
  'side',
  'entryDate',
  'entryTime',
  'exitDate',
  'exitTime',
  'entryPrice',
  'exitPrice',
  'stopLoss',
  'takeProfit',
  'lotSize',
  'commission',
  'swap',
  'fundingFee',
  'strategy',
  'setup',
  'marketCondition',
  'emotionalCondition',
  'mistakes',
  'notes',
  'status',
] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

export const REQUIRED_COLUMNS: ColumnKey[] = [
  'instrument',
  'side',
  'entryDate',
  'entryPrice',
  'lotSize',
];

export const columnMappingSchema = z.object({
  instrument: z.number().int().min(0).optional(),
  marketCategory: z.number().int().min(0).optional(),
  side: z.number().int().min(0).optional(),
  entryDate: z.number().int().min(0).optional(),
  entryTime: z.number().int().min(0).optional(),
  exitDate: z.number().int().min(0).optional(),
  exitTime: z.number().int().min(0).optional(),
  entryPrice: z.number().int().min(0).optional(),
  exitPrice: z.number().int().min(0).optional(),
  stopLoss: z.number().int().min(0).optional(),
  takeProfit: z.number().int().min(0).optional(),
  lotSize: z.number().int().min(0).optional(),
  commission: z.number().int().min(0).optional(),
  swap: z.number().int().min(0).optional(),
  fundingFee: z.number().int().min(0).optional(),
  strategy: z.number().int().min(0).optional(),
  setup: z.number().int().min(0).optional(),
  marketCondition: z.number().int().min(0).optional(),
  emotionalCondition: z.number().int().min(0).optional(),
  mistakes: z.number().int().min(0).optional(),
  notes: z.number().int().min(0).optional(),
  status: z.number().int().min(0).optional(),
});

export type ColumnMapping = z.infer<typeof columnMappingSchema>;

/** Heuristic header auto-detection; user always confirms the mapping. */
export function guessMapping(headers: readonly string[]): ColumnMapping {
  const aliases: Record<ColumnKey, string[]> = {
    instrument: ['instrument', 'symbol', 'pair', 'market', 'ticker'],
    marketCategory: ['category', 'market category', 'market type'],
    side: ['side', 'type', 'direction', 'buy/sell', 'position'],
    entryDate: ['entry date', 'date', 'open date', 'opendate', 'trade date'],
    entryTime: ['entry time', 'time', 'open time', 'opentime'],
    exitDate: ['exit date', 'close date', 'closedate'],
    exitTime: ['exit time', 'close time', 'closetime'],
    entryPrice: ['entry price', 'entry', 'open price', 'openprice'],
    exitPrice: ['exit price', 'exit', 'close price', 'closeprice'],
    stopLoss: ['stop loss', 'sl', 'stop', 'stoploss'],
    takeProfit: ['take profit', 'tp', 'target', 'takeprofit'],
    lotSize: ['lot size', 'lots', 'volume', 'size', 'quantity', 'qty'],
    commission: ['commission', 'fee', 'comm'],
    swap: ['swap', 'rollover'],
    fundingFee: ['funding', 'funding fee'],
    strategy: ['strategy', 'system', 'plan'],
    setup: ['setup', 'pattern'],
    marketCondition: ['market condition', 'condition'],
    emotionalCondition: ['emotion', 'emotional condition', 'mindset', 'psychology'],
    mistakes: ['mistakes', 'mistake', 'errors'],
    notes: ['notes', 'comment', 'comments', 'description'],
    status: ['status', 'state'],
  };
  const mapping: ColumnMapping = {};
  const normalized = headers.map((h) => h.trim().toLowerCase().replace(/[_-]/g, ' '));
  const keys = Object.keys(aliases) as ColumnKey[];

  // Pass 1: exact header matches (highest confidence).
  keys.forEach((key) => {
    const index = normalized.findIndex((h) => aliases[key].some((a) => h === a));
    if (index >= 0) mapping[key] = index;
  });
  // Pass 2: substring matches only for unmapped keys, longest alias first so
  // "entry price" wins over "entry" and "entry date" is not misdetected.
  keys.forEach((key) => {
    if (mapping[key] !== undefined) return;
    const candidates = aliases[key]
      .slice()
      .sort((a, b) => b.length - a.length)
      .map((alias) => ({ alias, index: normalized.findIndex((h) => h.includes(alias)) }))
      .filter((c) => c.index >= 0)
      .sort((a, b) => b.alias.length - a.alias.length || a.index - b.index);
    if (candidates[0]) mapping[key] = candidates[0].index;
  });
  return mapping;
}
