import type {
  EmotionalCondition,
  ISODate,
  MarketCategory,
  Timeframe,
  TradingSession,
} from './common';

/** Core statistics. Every field derives from actual trade records. */
export interface PerformanceSummary {
  initialBalance: number;
  balance: number;
  equity: number;
  netProfit: number;
  grossProfit: number;
  grossLoss: number;
  totalCosts: number;
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  cancelledTrades: number;
  wins: number;
  losses: number;
  breakEven: number;
  winRate: number;
  lossRate: number;
  profitFactor: number;
  expectancy: number;
  averageWin: number;
  averageLoss: number;
  averageRMultiple: number;
  averageRiskReward: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  largestWin: number;
  largestLoss: number;
  consecutiveWins: number;
  consecutiveLosses: number;
  averageTradeDurationMinutes: number;
}

export interface EquityPoint {
  date: ISODate;
  balance: number;
  equity: number;
  dailyPnl: number;
  cumulativePnl: number;
  drawdown: number;
  drawdownPercent: number;
  peak: number;
}

export interface PnlBucket {
  key: string;
  label: string;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
  winRate: number;
}

/** A single strategy's statistics, including sample-size awareness. */
export interface StrategyStats {
  strategy: string;
  isCustom: boolean;
  totalTrades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netProfit: number;
  profitFactor: number;
  averageRMultiple: number;
  averageRiskReward: number;
  maxDrawdown: number;
  sampleSize: number;
  statisticallyReliable: boolean;
  reliabilityNote: string;
}

export interface GroupedPerformance {
  instruments: PnlBucket[];
  timeframes: PnlBucket[];
  sessions: PnlBucket[];
  emotionalStates: PnlBucket[];
  strategies: PnlBucket[];
}

export interface CalendarDay {
  date: ISODate;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
  netResult: 'profit' | 'loss' | 'flat' | 'none';
}

export interface RiskSnapshot {
  openRiskExposure: number;
  openRiskPercent: number;
  dailyPnl: number;
  dailyLossLimit: number;
  dailyProfitTarget: number;
  lossLimitBreached: boolean;
  profitTargetReached: boolean;
  maxDrawdown: number;
  currentDrawdown: number;
  drawdownLimit: number;
  drawdownBreached: boolean;
  consecutiveLosses: number;
  consecutiveLossLimit: number;
  consecutiveLossBreached: boolean;
  warnings: string[];
}

/** Conservative default rules; the trader can change every threshold. */
export const DEFAULT_TRADING_RULES = {
  maxRiskPerTradePercent: 2,
  maxDailyLossPercent: 3,
  maxDailyProfitTargetPercent: 5,
  maxTotalOpenRiskPercent: 6,
  maxDrawdownPercent: 15,
  maxConsecutiveLosses: 3,
  requireStopLoss: true,
} as const;

export interface TradingRules {
  maxRiskPerTradePercent: number;
  maxDailyLossPercent: number;
  maxDailyProfitTargetPercent: number;
  maxTotalOpenRiskPercent: number;
  maxDrawdownPercent: number;
  maxConsecutiveLosses: number;
  requireStopLoss: boolean;
}

export interface AiReportPayload {
  period: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  summary: string;
  performance: Record<string, number | string>;
  strengths: string[];
  weaknesses: string[];
  mistakes: Array<{
    type: string;
    evidence: string;
    recommendation: string;
  }>;
  recommendations: string[];
  sample_size: number;
  confidence_notes: string[];
  /** Source hashes / counts proving the analysis used real records. */
  data_fingerprint: {
    tradeIds: string[];
    tradeCount: number;
    generatedAt: string;
  };
}
