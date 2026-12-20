import type {
  EmotionalCondition,
  MarketCondition,
  Trade,
  TradingAccount,
  TradingRules,
} from '@tradelog/shared-types';
import { DEFAULT_TRADING_RULES } from '@tradelog/shared-types';
import {
  resolveSpec,
  computeGrossPnl,
  computeInitialRisk,
  computeNetPnl,
  computeRMultiple,
  computeRiskReward,
  money,
  resolveQuoteToAccountRate,
} from '@tradelog/trading-engine';
import { DEFAULT_STRATEGIES } from './strategies';

/**
 * Deterministic DEMO dataset. Every demo screen is clearly badged "DEMO DATA".
 * These records are synthetic and are never mixed with real Supabase records.
 */
export interface DemoDataset {
  account: TradingAccount;
  trades: Trade[];
  rules: TradingRules;
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSDT', 'ETHUSDT'];
const BASE_PRICES: Record<string, number> = {
  EURUSD: 1.085,
  GBPUSD: 1.265,
  USDJPY: 149.5,
  XAUUSD: 2340,
  BTCUSDT: 64500,
  ETHUSDT: 3150,
};
const EMOTIONS: EmotionalCondition[] = ['calm', 'focused', 'confident', 'neutral', 'anxious', 'frustrated', 'revenge', 'greedy'];
const CONDITIONS: MarketCondition[] = ['trending_up', 'trending_down', 'ranging', 'volatile', 'low_volatility', 'news_event'];
const MISTAKES = ['Moving stop loss', 'Oversized position', 'Early exit', 'No trade plan', 'Chasing price', 'Revenge trade'];

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
function iso(d: Date): string {
  return d.toISOString();
}

export function createDemoDataset(seed = 42, count = 148): DemoDataset {
  const rand = mulberry32(seed);
  const now = new Date();
  const userId = 'demo-user-0000-0000-0000-000000000001';
  const accountId = 'demo-account-000-0000-0000-000000000001';

  const account: TradingAccount = {
    id: accountId,
    userId,
    name: 'Demo Trading Account',
    broker: 'Demo Broker (sample contract specs)',
    currency: 'USD',
    initialBalance: 10000,
    balance: 10000,
    isDemo: true,
    createdAt: iso(new Date(now.getTime() - 200 * 86400000)),
    updatedAt: iso(now),
  };

  const trades: Trade[] = [];
  for (let i = 0; i < count; i += 1) {
    // Density is higher in the last 30 days so short filters remain useful.
    const daysAgo = i < 12 ? Math.floor(rand() * 1) : Math.floor(Math.pow(rand(), 1.8) * 180);
    const entry = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 6 + Math.floor(rand() * 14), Math.floor(rand() * 60)));
    entry.setUTCDate(entry.getUTCDate() - daysAgo);
    const duration = 8 + Math.floor(rand() * 200);
    const exit = new Date(entry.getTime() + duration * 60000);

    const instrument = SYMBOLS[Math.floor(rand() * SYMBOLS.length)]!;
    const spec = resolveSpec(instrument);
    // Convert the quote currency into the account currency (USD). Without
    // this, JPY pairs would be incorrectly treated as USD and dominate P&L.
    const conversion = resolveQuoteToAccountRate(spec, 'USD', null, BASE_PRICES[instrument]).rate;
    const side = rand() > 0.5 ? 'buy' : 'sell';
    const entryPrice = money(BASE_PRICES[instrument]! * (0.97 + rand() * 0.06), spec.tickSize < 0.001 ? 5 : 2);
    const riskTicks = 8 + Math.floor(rand() * 40);
    const distance = riskTicks * spec.tickSize * (instrument === 'USDJPY' ? 10 : 1);
    const stopLoss = side === 'buy' ? money(entryPrice - distance, 5) : money(entryPrice + distance, 5);
    const rr = [1, 1.5, 2, 2.5, 3][Math.floor(rand() * 5)]!;
    const takeProfit = side === 'buy' ? money(entryPrice + distance * rr, 5) : money(entryPrice - distance * rr, 5);

    const isOpen = i === 0 || i === 5; // two floating positions
    const win = rand() > 0.46;
    const exitPrice = isOpen
      ? null
      : win
        ? side === 'buy'
          ? money(entryPrice + distance * rr * (0.5 + rand() * 0.6), 5)
          : money(entryPrice - distance * rr * (0.5 + rand() * 0.6), 5)
        : side === 'buy'
          ? money(entryPrice - distance * (0.4 + rand() * 0.8), 5)
          : money(entryPrice + distance * (0.4 + rand() * 0.8), 5);

    const lotSize = money(0.1 + rand() * 1.9, 2);
    const commission = money(lotSize * (spec.category === 'crypto' ? 2 : 6), 2);
    const swap = spec.hasSwap ? money((rand() - 0.6) * lotSize * 3, 2) : 0;
    const fundingFee = spec.category === 'crypto' ? money(rand() * lotSize * 0.5, 2) : 0;
    const grossPnl = exitPrice != null
      ? computeGrossPnl({
          side,
          entryPrice,
          exitPrice,
          lotSize,
          contractSize: spec.contractSize,
          quantity: null,
          conversionRate: conversion,
        })
      : 0;
    const netPnl = exitPrice != null ? computeNetPnl({ grossPnl, commission, swap, fundingFee }) : 0;
    const initialRisk = computeInitialRisk({
      entryPrice,
      stopLoss,
      lotSize,
      contractSize: spec.contractSize,
      conversionRate: conversion,
    });

    const strategy = DEFAULT_STRATEGIES[Math.floor(rand() * DEFAULT_STRATEGIES.length)]!;
    const mistakes: string[] = [];
    if (rand() > 0.82) mistakes.push(MISTAKES[Math.floor(rand() * MISTAKES.length)]!);
    const emotional = EMOTIONS[Math.floor(rand() * EMOTIONS.length)]!;

    trades.push({
      id: `demo-trade-${pad(i + 1)}-0000-0000-000000000000`,
      userId,
      accountId,
      instrument,
      marketCategory: spec.category,
      side,
      timeframe: ['M5', 'M15', 'H1', 'H4'][Math.floor(rand() * 4)]!,
      session: ['asian', 'london', 'new_york', 'london_new_york'][Math.floor(rand() * 4)]!,
      entryAt: iso(entry),
      exitAt: isOpen ? null : iso(exit),
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice,
      lotSize,
      quantity: null,
      contractSize: spec.contractSize,
      initialRisk,
      riskPercent: money((initialRisk / account.initialBalance) * 100),
      grossPnl,
      commission,
      swap,
      fundingFee,
      netPnl,
      rMultiple: computeRMultiple(netPnl, initialRisk),
      strategy,
      setup: rand() > 0.5 ? 'Retest' : 'Impulse',
      entryReason: 'Demo entry reason — synthetic example.',
      exitReason: isOpen ? null : win ? 'Target reached' : 'Stop loss hit',
      marketCondition: CONDITIONS[Math.floor(rand() * CONDITIONS.length)]!,
      emotionalCondition: emotional,
      mistakes,
      lessonsLearned: mistakes.length ? 'Demo lesson: follow the plan and respect the stop.' : null,
      notes: null,
      tags: ['demo'],
      preTradeScreenshotUrl: null,
      postTradeScreenshotUrl: null,
      status: isOpen ? 'open' : 'closed',
      createdAt: iso(entry),
      updatedAt: iso(exit),
    });
  }

  const realized = trades.filter((t) => t.status === 'closed').reduce((s, t) => s + (t.netPnl ?? 0), 0);
  account.balance = money(account.initialBalance + realized);

  return { account, trades, rules: { ...DEFAULT_TRADING_RULES }, };
}

/** Floating P&L for the demo open positions at a fixed mark price. */
export function demoFloatingPnl(trades: readonly Trade[]): number {
  return money(
    trades
      .filter((t) => t.status === 'open')
      .reduce((acc, t) => {
        const markPrice = t.side === 'buy' ? t.entryPrice * 1.004 : t.entryPrice * 0.996;
        const spec = resolveSpec(t.instrument);
        const conversion = resolveQuoteToAccountRate(spec, 'USD', null, t.entryPrice).rate;
        return (
          acc +
          computeGrossPnl({
            side: t.side,
            entryPrice: t.entryPrice,
            exitPrice: markPrice,
            lotSize: t.lotSize,
            contractSize: t.contractSize ?? spec.contractSize,
            conversionRate: conversion,
          })
        );
      }, 0),
  );
}

export { computeRiskReward };
