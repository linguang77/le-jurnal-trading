import type {
  EmotionalCondition,
  ISODate,
  ISOTimestamp,
  MarketCondition,
  MarketCategory,
  Side,
  Timeframe,
  TradeStatus,
  TradingSession,
  UUID,
} from './common';

/**
 * The canonical trade record shared by web, mobile, Supabase and the engine.
 * Monetary fields are numbers at the application boundary; persistence uses
 * NUMERIC columns and the engine uses Decimal internally for arithmetic.
 *
 * SIGN CONVENTION (documented and enforced everywhere):
 * - Gross P&L > 0 means a profit, < 0 means a loss.
 * - Costs (commission + swap + fundingFee) are stored as POSITIVE numbers and
 *   are SUBTRACTED: netPnl = grossPnl - commission - swap - fundingFee.
 * - Initial risk is a POSITIVE amount of account currency at risk.
 * - R-multiple = netPnl / initialRisk (negative R = losing trade).
 */
export interface Trade {
  id: UUID;
  userId: UUID;
  accountId: UUID;

  instrument: string;
  marketCategory: MarketCategory;
  side: Side;
  timeframe?: Timeframe | string | null;
  session?: TradingSession | string | null;

  entryAt: ISOTimestamp;
  exitAt?: ISOTimestamp | null;
  entryPrice: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  exitPrice?: number | null;

  /** Lots (Forex/XAUUSD). For crypto this may be the order quantity. */
  lotSize: number;
  /** Optional explicit units; when absent, lotSize * contractSize is used. */
  quantity?: number | null;
  /** Optional per-trade contract-size override. */
  contractSize?: number | null;

  initialRisk?: number | null;
  riskPercent?: number | null;
  grossPnl?: number | null;
  /** Costs are positive numbers. */
  commission: number;
  swap: number;
  fundingFee: number;
  netPnl?: number | null;
  rMultiple?: number | null;

  strategy?: string | null;
  setup?: string | null;
  entryReason?: string | null;
  exitReason?: string | null;
  marketCondition?: MarketCondition | null;
  emotionalCondition?: EmotionalCondition | null;
  /** Trader's confidence at entry, expressed with an emoji scale. */
  confidence?: 'sangat_rendah' | 'rendah' | 'sedang' | 'tinggi' | 'sangat_tinggi' | null;
  mistakes: string[];
  lessonsLearned?: string | null;
  notes?: string | null;
  tags: string[];

  preTradeScreenshotUrl?: string | null;
  postTradeScreenshotUrl?: string | null;
  /** TradingView manual journal: chart link and the four screenshot categories. */
  chartUrl?: string | null;
  entryConfirmationScreenshotUrl?: string | null;
  duringTradeScreenshotUrl?: string | null;
  /** Where the record originated: manual, MT4, MT5, TradingView journal, Excel. */
  source?: 'manual' | 'mt4' | 'mt5' | 'tradingview' | 'excel' | null;
  /** TradingView alert this trade was matched or manually linked to. */
  linkedAlertId?: string | null;

  status: TradeStatus;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export const TRADE_CONFIDENCE_OPTIONS = [
  { value: 'sangat_rendah', emoji: '😰', label: 'Sangat rendah' },
  { value: 'rendah', emoji: '😕', label: 'Rendah' },
  { value: 'sedang', emoji: '😐', label: 'Sedang' },
  { value: 'tinggi', emoji: '🙂', label: 'Tinggi' },
  { value: 'sangat_tinggi', emoji: '😎', label: 'Sangat tinggi' },
] as const;

export type TradeConfidence = (typeof TRADE_CONFIDENCE_OPTIONS)[number]['value'];

/** Fields the user supplies when creating/editing a trade (server fills the rest). */
export type TradeInput = Omit<
  Trade,
  | 'id'
  | 'userId'
  | 'grossPnl'
  | 'netPnl'
  | 'rMultiple'
  | 'createdAt'
  | 'updatedAt'
> & {
  id?: UUID;
  /** Optional explicit quote -> account conversion rate (auto-detected when absent). */
  conversionRate?: number | null;
};

export interface TradingAccount {
  id: UUID;
  userId: UUID;
  name: string;
  broker: string;
  currency: string;
  initialBalance: number;
  /** Current cash balance after realized P&L and deposits/withdrawals. */
  balance: number;
  isDemo: boolean;
  createdAt: ISOTimestamp;
  updatedAt: ISOTimestamp;
}

export interface AccountTransaction {
  id: UUID;
  userId: UUID;
  accountId: UUID;
  type: 'deposit' | 'withdrawal' | 'fee' | 'adjustment';
  amount: number;
  occurredAt: ISOTimestamp;
  note?: string | null;
  createdAt: ISOTimestamp;
}

/** A trade enriched with live mark-to-market values (open positions only). */
export interface FloatingTradeResult {
  tradeId: UUID;
  unrealizedPnl: number;
  unrealizedNetPnl: number;
  currentPrice: number;
  equityImpact: number;
  asOf: ISOTimestamp;
}
