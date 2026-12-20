import type { Trade, TradingAccount, TradingRules } from '@tradelog/shared-types';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number => (v == null ? 0 : Number(v));
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function tradeFromRow(row: Row): Trade {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountId: String(row.account_id),
    instrument: String(row.instrument),
    marketCategory: row.market_category as Trade['marketCategory'],
    side: row.side as Trade['side'],
    timeframe: str(row.timeframe),
    session: str(row.session),
    entryAt: String(row.entry_at),
    exitAt: str(row.exit_at),
    entryPrice: num(row.entry_price),
    stopLoss: row.stop_loss == null ? null : num(row.stop_loss),
    takeProfit: row.take_profit == null ? null : num(row.take_profit),
    exitPrice: row.exit_price == null ? null : num(row.exit_price),
    lotSize: num(row.lot_size),
    quantity: row.quantity == null ? null : num(row.quantity),
    contractSize: row.contract_size == null ? null : num(row.contract_size),
    initialRisk: row.initial_risk == null ? null : num(row.initial_risk),
    riskPercent: row.risk_percent == null ? null : num(row.risk_percent),
    grossPnl: row.gross_pnl == null ? null : num(row.gross_pnl),
    commission: num(row.commission),
    swap: num(row.swap),
    fundingFee: num(row.funding_fee),
    netPnl: row.net_pnl == null ? null : num(row.net_pnl),
    rMultiple: row.r_multiple == null ? null : num(row.r_multiple),
    strategy: str(row.strategy),
    setup: str(row.setup),
    entryReason: str(row.entry_reason),
    exitReason: str(row.exit_reason),
    marketCondition: row.market_condition as Trade['marketCondition'],
    emotionalCondition: row.emotional_condition as Trade['emotionalCondition'],
    confidence: (row.confidence as Trade['confidence']) ?? null,
    mistakes: arr(row.mistakes),
    lessonsLearned: str(row.lessons_learned),
    notes: str(row.notes),
    tags: arr(row.tags),
    preTradeScreenshotUrl: str(row.pre_trade_screenshot_url),
    postTradeScreenshotUrl: str(row.post_trade_screenshot_url),
    chartUrl: str(row.chart_url),
    entryConfirmationScreenshotUrl: str(row.entry_confirmation_screenshot_url),
    duringTradeScreenshotUrl: str(row.during_trade_screenshot_url),
    source: (row.source as Trade['source']) ?? null,
    linkedAlertId: str(row.linked_alert_id),
    status: row.status as Trade['status'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function tradeToRow(trade: Trade): Row {
  return {
    id: trade.id,
    user_id: trade.userId,
    account_id: trade.accountId,
    instrument: trade.instrument,
    market_category: trade.marketCategory,
    side: trade.side,
    timeframe: trade.timeframe,
    session: trade.session,
    entry_at: trade.entryAt,
    exit_at: trade.exitAt,
    entry_price: trade.entryPrice,
    stop_loss: trade.stopLoss,
    take_profit: trade.takeProfit,
    exit_price: trade.exitPrice,
    lot_size: trade.lotSize,
    quantity: trade.quantity,
    contract_size: trade.contractSize,
    initial_risk: trade.initialRisk,
    risk_percent: trade.riskPercent,
    gross_pnl: trade.grossPnl,
    commission: trade.commission,
    swap: trade.swap,
    funding_fee: trade.fundingFee,
    net_pnl: trade.netPnl,
    r_multiple: trade.rMultiple,
    strategy: trade.strategy,
    setup: trade.setup,
    entry_reason: trade.entryReason,
    exit_reason: trade.exitReason,
    market_condition: trade.marketCondition,
    emotional_condition: trade.emotionalCondition,
    confidence: trade.confidence,
    mistakes: trade.mistakes,
    lessons_learned: trade.lessonsLearned,
    notes: trade.notes,
    tags: trade.tags,
    pre_trade_screenshot_url: trade.preTradeScreenshotUrl,
    post_trade_screenshot_url: trade.postTradeScreenshotUrl,
    chart_url: trade.chartUrl,
    entry_confirmation_screenshot_url: trade.entryConfirmationScreenshotUrl,
    during_trade_screenshot_url: trade.duringTradeScreenshotUrl,
    source: trade.source,
    linked_alert_id: trade.linkedAlertId,
    status: trade.status,
  };
}

export function accountFromRow(row: Row): TradingAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    broker: String(row.broker ?? ''),
    currency: String(row.currency ?? 'USD'),
    initialBalance: num(row.initial_balance),
    balance: num(row.balance),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function rulesFromRow(row: Row): TradingRules {
  return {
    maxRiskPerTradePercent: num(row.max_risk_per_trade_percent),
    maxDailyLossPercent: num(row.max_daily_loss_percent),
    maxDailyProfitTargetPercent: num(row.max_daily_profit_target_percent),
    maxTotalOpenRiskPercent: num(row.max_total_open_risk_percent),
    maxDrawdownPercent: num(row.max_drawdown_percent),
    maxConsecutiveLosses: num(row.max_consecutive_losses),
    requireStopLoss: Boolean(row.require_stop_loss),
  };
}
