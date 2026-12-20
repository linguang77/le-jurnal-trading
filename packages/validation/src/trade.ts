import { z } from 'zod';
import {
  EMOTIONAL_CONDITIONS,
  MARKET_CATEGORIES,
  MARKET_CONDITIONS,
  SIDES,
  TRADE_STATUSES,
} from '@tradelog/shared-types';

// Order matters: z.coerce.number() turns null/'' into 0, so the empty cases
// must be matched first.
const optionalNumber = z
  .union([z.literal(''), z.null(), z.undefined(), z.coerce.number()])
  .transform((v) => (v === '' || v === undefined ? null : v));

const requiredPositive = z.coerce.number({ invalid_type_error: 'Must be a number' }).positive('Must be greater than zero');

/** Form-level schema. Dates and times are separate inputs, merged by `formToTradeInput`. */
export const tradeFormSchema = z
  .object({
    // IDs are server-generated; demo IDs are not UUIDs, so no format check here.
    id: z.string().optional(),
    accountId: z.string().uuid().optional(),
    instrument: z.string().trim().min(1, 'Instrument is required').max(30),
    marketCategory: z.enum(MARKET_CATEGORIES),
    side: z.enum(SIDES),
    timeframe: z.string().max(10).optional().nullable(),
    session: z.string().max(30).optional().nullable(),
    entryDate: z.string().min(1, 'Entry date is required'),
    entryTime: z.string().min(1, 'Entry time is required'),
    exitDate: z.string().optional().nullable(),
    exitTime: z.string().optional().nullable(),
    entryPrice: requiredPositive,
    stopLoss: optionalNumber,
    takeProfit: optionalNumber,
    exitPrice: optionalNumber,
    lotSize: requiredPositive,
    quantity: optionalNumber,
    contractSize: optionalNumber,
    initialRisk: optionalNumber,
    /** Explicit quote -> account FX rate (e.g. USD -> IDR). Auto when empty. */
    conversionRate: optionalNumber,
    riskPercent: optionalNumber,
    commission: z.coerce.number().min(0).default(0),
    swap: z.coerce.number().default(0),
    fundingFee: z.coerce.number().min(0).default(0),
    strategy: z.string().max(80).optional().nullable(),
    setup: z.string().max(120).optional().nullable(),
    entryReason: z.string().max(2000).optional().nullable(),
    exitReason: z.string().max(2000).optional().nullable(),
    marketCondition: z.enum(MARKET_CONDITIONS).optional().nullable(),
    emotionalCondition: z.enum(EMOTIONAL_CONDITIONS).optional().nullable(),
    confidence: z.enum(['sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi']).optional().nullable(),
    mistakes: z.array(z.string()).default([]),
    lessonsLearned: z.string().max(2000).optional().nullable(),
    notes: z.string().max(4000).optional().nullable(),
    tags: z.array(z.string()).default([]),
    preTradeScreenshotUrl: z.string().max(500).optional().nullable(),
    postTradeScreenshotUrl: z.string().max(500).optional().nullable(),
    chartUrl: z.string().max(500).optional().nullable(),
    entryConfirmationScreenshotUrl: z.string().max(500).optional().nullable(),
    duringTradeScreenshotUrl: z.string().max(500).optional().nullable(),
    source: z.enum(['manual', 'mt4', 'mt5', 'tradingview', 'excel']).optional().nullable(),
    linkedAlertId: z.string().max(80).optional().nullable(),
    status: z.enum(TRADE_STATUSES),
  })
  .superRefine((data, ctx) => {
    if (data.status !== 'closed') return;
    if (!data.exitDate || !data.exitTime) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['exitDate'], message: 'Exit date and time are required for closed trades' });
    }
    if (data.exitPrice === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['exitPrice'], message: 'Exit price is required for closed trades' });
    }
  });

export type TradeFormValues = z.input<typeof tradeFormSchema>;

/** API/persistence schema: strict, already-normalized values. */
export const tradeInputSchema = z.object({
  accountId: z.string().uuid(),
  instrument: z.string().trim().min(1).max(30),
  marketCategory: z.enum(MARKET_CATEGORIES),
  side: z.enum(SIDES),
  timeframe: z.string().nullable().optional(),
  session: z.string().nullable().optional(),
  entryAt: z.string().datetime({ offset: true }),
  exitAt: z.string().datetime({ offset: true }).nullable().optional(),
  entryPrice: z.number().positive(),
  stopLoss: z.number().positive().nullable().optional(),
  takeProfit: z.number().positive().nullable().optional(),
  exitPrice: z.number().positive().nullable().optional(),
  lotSize: z.number().positive(),
  quantity: z.number().positive().nullable().optional(),
  contractSize: z.number().positive().nullable().optional(),
  initialRisk: z.number().min(0).nullable().optional(),
  riskPercent: z.number().min(0).max(100).nullable().optional(),
  commission: z.number().min(0),
  swap: z.number(),
  fundingFee: z.number().min(0),
  strategy: z.string().nullable().optional(),
  setup: z.string().nullable().optional(),
  entryReason: z.string().nullable().optional(),
  exitReason: z.string().nullable().optional(),
  marketCondition: z.enum(MARKET_CONDITIONS).nullable().optional(),
  emotionalCondition: z.enum(EMOTIONAL_CONDITIONS).nullable().optional(),
  confidence: z.enum(['sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi']).nullable().optional(),
  mistakes: z.array(z.string()),
  lessonsLearned: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  tags: z.array(z.string()),
  preTradeScreenshotUrl: z.string().nullable().optional(),
  postTradeScreenshotUrl: z.string().nullable().optional(),
  chartUrl: z.string().nullable().optional(),
  entryConfirmationScreenshotUrl: z.string().nullable().optional(),
  duringTradeScreenshotUrl: z.string().nullable().optional(),
  source: z.enum(['manual', 'mt4', 'mt5', 'tradingview', 'excel']).nullable().optional(),
  linkedAlertId: z.string().nullable().optional(),
  status: z.enum(TRADE_STATUSES),
});

/** Combine a `YYYY-MM-DD` date and `HH:mm` time into an ISO timestamp. */
export function combineDateTime(date: string, time: string): string {
  const safeTime = time && time.length === 5 ? `${time}:00` : time || '00:00:00';
  return new Date(`${date}T${safeTime}`).toISOString();
}

export function splitDateTime(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}
