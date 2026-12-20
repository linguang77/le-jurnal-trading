import type { Trade, TradingAccount, TradingRules } from '@tradelog/shared-types';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? null : String(v));
const num = (v: unknown) => (v == null ? 0 : Number(v));
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function tradeFromRow(row: Row): Trade {
  return {
    id: String(row.id), userId: String(row.user_id), accountId: String(row.account_id),
    instrument: String(row.instrument), marketCategory: row.market_category as Trade['marketCategory'],
    side: row.side as Trade['side'], timeframe: str(row.timeframe), session: str(row.session),
    entryAt: String(row.entry_at), exitAt: str(row.exit_at), entryPrice: num(row.entry_price),
    stopLoss: row.stop_loss == null ? null : num(row.stop_loss),
    takeProfit: row.take_profit == null ? null : num(row.take_profit),
    exitPrice: row.exit_price == null ? null : num(row.exit_price), lotSize: num(row.lot_size),
    quantity: row.quantity == null ? null : num(row.quantity),
    contractSize: row.contract_size == null ? null : num(row.contract_size),
    initialRisk: row.initial_risk == null ? null : num(row.initial_risk),
    riskPercent: row.risk_percent == null ? null : num(row.risk_percent),
    grossPnl: row.gross_pnl == null ? null : num(row.gross_pnl), commission: num(row.commission),
    swap: num(row.swap), fundingFee: num(row.funding_fee),
    netPnl: row.net_pnl == null ? null : num(row.net_pnl), rMultiple: row.r_multiple == null ? null : num(row.r_multiple),
    strategy: str(row.strategy), setup: str(row.setup), entryReason: str(row.entry_reason),
    exitReason: str(row.exit_reason), marketCondition: row.market_condition as Trade['marketCondition'],
    emotionalCondition: row.emotional_condition as Trade['emotionalCondition'], mistakes: arr(row.mistakes),
    lessonsLearned: str(row.lessons_learned), notes: str(row.notes), tags: arr(row.tags),
    preTradeScreenshotUrl: str(row.pre_trade_screenshot_url), postTradeScreenshotUrl: str(row.post_trade_screenshot_url),
    status: row.status as Trade['status'], createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export function tradeToRow(t: Trade): Row {
  return {
    id: t.id, user_id: t.userId, account_id: t.accountId, instrument: t.instrument,
    market_category: t.marketCategory, side: t.side, timeframe: t.timeframe, session: t.session,
    entry_at: t.entryAt, exit_at: t.exitAt, entry_price: t.entryPrice, stop_loss: t.stopLoss,
    take_profit: t.takeProfit, exit_price: t.exitPrice, lot_size: t.lotSize, quantity: t.quantity,
    contract_size: t.contractSize, initial_risk: t.initialRisk, risk_percent: t.riskPercent,
    gross_pnl: t.grossPnl, commission: t.commission, swap: t.swap, funding_fee: t.fundingFee,
    net_pnl: t.netPnl, r_multiple: t.rMultiple, strategy: t.strategy, setup: t.setup,
    entry_reason: t.entryReason, exit_reason: t.exitReason, market_condition: t.marketCondition,
    emotional_condition: t.emotionalCondition, mistakes: t.mistakes, lessons_learned: t.lessonsLearned,
    notes: t.notes, tags: t.tags, pre_trade_screenshot_url: t.preTradeScreenshotUrl,
    post_trade_screenshot_url: t.postTradeScreenshotUrl, status: t.status,
  };
}

export function accountFromRow(row: Row): TradingAccount {
  return {
    id: String(row.id), userId: String(row.user_id), name: String(row.name),
    broker: String(row.broker ?? ''), currency: String(row.currency ?? 'USD'),
    initialBalance: num(row.initial_balance), balance: num(row.balance), isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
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
