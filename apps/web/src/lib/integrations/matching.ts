/**
 * Pure signal-to-trade matching. No Supabase / Next.js imports on purpose:
 * this module is exercised directly by Vitest and by the matches route.
 */

import { normalizeSymbol } from './payload';
import type {
  MatchableAlert,
  MatchableTrade,
  MatchCandidate,
  MatchMode,
  MatchResult,
  MatchSuggestion,
  MatchWeights,
  SuggestMatchOptions,
} from './types';

/** Relative influence of each factor. Disabled factors are redistributed. */
export const MATCH_WEIGHTS: MatchWeights = {
  symbol: 0.4,
  side: 0.25,
  time: 0.2,
  timeframe: 0.05,
  price: 0.07,
  account: 0.03,
};

export const DEFAULT_MATCH_OPTIONS: Required<SuggestMatchOptions> = {
  maxCandidates: 5,
  autoMatchThreshold: 0.85,
  ambiguityMargin: 0.08,
  timeDecayMinutes: 120,
  priceDecayPercent: 0.5,
  plausibleThreshold: 0.35,
  useTimeframe: true,
  useAccount: false,
};

interface ResolvedOptions extends Required<SuggestMatchOptions> {}

function resolveOptions(options: SuggestMatchOptions = {}): ResolvedOptions {
  return {
    maxCandidates: options.maxCandidates ?? DEFAULT_MATCH_OPTIONS.maxCandidates,
    autoMatchThreshold: options.autoMatchThreshold ?? DEFAULT_MATCH_OPTIONS.autoMatchThreshold,
    ambiguityMargin: options.ambiguityMargin ?? DEFAULT_MATCH_OPTIONS.ambiguityMargin,
    timeDecayMinutes: options.timeDecayMinutes ?? DEFAULT_MATCH_OPTIONS.timeDecayMinutes,
    priceDecayPercent: options.priceDecayPercent ?? DEFAULT_MATCH_OPTIONS.priceDecayPercent,
    plausibleThreshold: options.plausibleThreshold ?? DEFAULT_MATCH_OPTIONS.plausibleThreshold,
    useTimeframe: options.useTimeframe ?? DEFAULT_MATCH_OPTIONS.useTimeframe,
    useAccount: options.useAccount ?? DEFAULT_MATCH_OPTIONS.useAccount,
  };
}

function actionSide(action: string): 'buy' | 'sell' | null {
  const s = String(action ?? '').trim().toLowerCase();
  if (s === 'buy' || s === 'long' || s === 'bullish' || s.startsWith('buy')) return 'buy';
  if (s === 'sell' || s === 'short' || s === 'bearish' || s.startsWith('sell')) return 'sell';
  return null;
}

function round(value: number, digits = 4): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function numeric(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Score one alert/trade pair. Every factor returns 0..1 plus a human reason.
 * Missing optional data yields a neutral 0.5 rather than a false mismatch.
 */
export function scorePair(
  alert: MatchableAlert,
  trade: MatchableTrade,
  options: SuggestMatchOptions = {},
): MatchCandidate {
  const opts = resolveOptions(options);
  const factors: Array<{ key: keyof MatchWeights; value: number; reason: string }> = [];

  const alertSymbol = normalizeSymbol(alert.symbol);
  const tradeSymbol = normalizeSymbol(trade.instrument);
  const symbolMatch = alertSymbol.length > 0 && alertSymbol === tradeSymbol;
  factors.push({
    key: 'symbol',
    value: symbolMatch ? 1 : 0,
    reason: symbolMatch
      ? `Symbol ${alertSymbol} matches`
      : `Symbol mismatch (${alertSymbol || 'unknown'} vs ${tradeSymbol || 'unknown'})`,
  });

  const wantedSide = actionSide(alert.action);
  const actualSide = String(trade.side ?? '').toLowerCase();
  if (wantedSide === null) {
    factors.push({ key: 'side', value: 0.5, reason: `Alert action "${alert.action}" has no known side` });
  } else if (wantedSide === actualSide) {
    factors.push({ key: 'side', value: 1, reason: `Side ${actualSide} matches` });
  } else {
    factors.push({ key: 'side', value: 0, reason: `Side mismatch (${wantedSide} vs ${actualSide})` });
  }

  const signalMs = alert.receivedAt ? Date.parse(alert.receivedAt) : Number.NaN;
  const entryMs = Date.parse(trade.entryAt);
  const delaySeconds =
    Number.isFinite(signalMs) && Number.isFinite(entryMs) ? Math.round((entryMs - signalMs) / 1000) : 0;
  if (!Number.isFinite(signalMs)) {
    factors.push({ key: 'time', value: 0.5, reason: 'Signal time unavailable (neutral)' });
  } else {
    const deltaMinutes = Math.abs(entryMs - signalMs) / 60000;
    const value = Math.exp(-deltaMinutes / Math.max(opts.timeDecayMinutes, 0.0001));
    factors.push({
      key: 'time',
      value,
      reason: `Entry ${Math.round(deltaMinutes)} min from signal`,
    });
  }

  const alertPrice = numeric(alert.price);
  const tradePrice = numeric(trade.entryPrice);
  const priceDifference = alertPrice !== null && tradePrice !== null
    ? Math.abs(tradePrice - alertPrice)
    : 0;
  const priceDifferencePercent =
    alertPrice !== null && alertPrice !== 0
      ? (priceDifference / Math.abs(alertPrice)) * 100
      : 0;
  if (alertPrice === null || tradePrice === null || alertPrice === 0) {
    factors.push({ key: 'price', value: 0.5, reason: 'Price comparison unavailable (neutral)' });
  } else {
    const value = Math.exp(-priceDifferencePercent / Math.max(opts.priceDecayPercent, 0.0001));
    factors.push({
      key: 'price',
      value,
      reason: `Entry price ${round(priceDifferencePercent, 3)}% from signal price`,
    });
  }

  if (opts.useTimeframe) {
    const aTf = String(alert.timeframe ?? '').trim().toUpperCase();
    const tTf = String(trade.timeframe ?? '').trim().toUpperCase();
    if (!aTf || !tTf) {
      factors.push({ key: 'timeframe', value: 0.5, reason: 'Timeframe unavailable (neutral)' });
    } else if (aTf === tTf) {
      factors.push({ key: 'timeframe', value: 1, reason: `Timeframe ${tTf} matches` });
    } else {
      factors.push({ key: 'timeframe', value: 0, reason: `Timeframe mismatch (${aTf} vs ${tTf})` });
    }
  }

  if (opts.useAccount) {
    const aAcc = alert.accountId ? String(alert.accountId) : '';
    const tAcc = trade.accountId ? String(trade.accountId) : '';
    if (!aAcc || !tAcc) {
      factors.push({ key: 'account', value: 0.5, reason: 'Account unavailable (neutral)' });
    } else if (aAcc === tAcc) {
      factors.push({ key: 'account', value: 1, reason: 'Account matches' });
    } else {
      factors.push({ key: 'account', value: 0, reason: 'Account mismatch' });
    }
  }

  const activeWeight = factors.reduce((sum, f) => sum + MATCH_WEIGHTS[f.key], 0);
  const rawScore = activeWeight > 0
    ? factors.reduce((sum, f) => sum + MATCH_WEIGHTS[f.key] * f.value, 0) / activeWeight
    : 0;

  return {
    tradeId: trade.id,
    score: round(rawScore),
    reasons: factors.map((f) => f.reason),
    priceDifference: round(priceDifference, 8),
    priceDifferencePercent: round(priceDifferencePercent, 6),
    executionDelaySeconds: delaySeconds,
  };
}

/**
 * Rank all trades for every alert. Ambiguity guard:
 *  - >=2 plausible candidates within AMBIGUITY_MARGIN of the best score, or
 *  - more than maxCandidates plausible candidates
 * means NO automatic selection. A `matched` status requires a single clear
 * winner at or above autoMatchThreshold.
 */
export function suggestMatches(
  alerts: MatchableAlert[],
  trades: MatchableTrade[],
  options: SuggestMatchOptions = {},
): MatchSuggestion[] {
  const opts = resolveOptions(options);
  return alerts.map((alert) => {
    const candidates = trades
      .map((trade) => scorePair(alert, trade, opts))
      .filter((c) => c.score >= opts.plausibleThreshold)
      .sort((a, b) => b.score - a.score || a.tradeId.localeCompare(b.tradeId));

    const tooMany = candidates.length > opts.maxCandidates;
    const closeRunnerUp =
      candidates.length >= 2 && candidates[0].score - candidates[1].score < opts.ambiguityMargin;
    const ambiguous = tooMany || closeRunnerUp;
    const winner = candidates[0];
    const autoMatched =
      !ambiguous && winner !== undefined && winner.score >= opts.autoMatchThreshold;

    const reasons: string[] = [];
    if (candidates.length === 0) {
      reasons.push('No plausible candidate found');
    } else if (tooMany) {
      reasons.push(`Ambiguous: ${candidates.length} plausible candidates (max ${opts.maxCandidates})`);
    } else if (closeRunnerUp) {
      reasons.push(
        `Ambiguous: top scores ${winner.score} and ${candidates[1].score} differ by less than ${opts.ambiguityMargin}`,
      );
    } else if (!autoMatched) {
      reasons.push(`Best score ${winner.score} is below the auto-match threshold ${opts.autoMatchThreshold}`);
    } else {
      reasons.push(...winner.reasons);
      reasons.push(`Auto-matched with score ${winner.score}`);
    }

    return {
      alertId: alert.id,
      status: autoMatched ? ('matched' as const) : ('unmatched' as const),
      selectedTradeId: autoMatched ? winner.tradeId : null,
      ambiguous,
      score: winner?.score ?? null,
      reasons,
      candidates,
    };
  });
}

/** Build a persisted match record for an automatic or user-confirmed link. */
export function confirmMatch(
  alert: MatchableAlert,
  trade: MatchableTrade,
  mode: MatchMode,
): MatchResult {
  const candidate = scorePair(alert, trade);
  const detailReasons = [
    `Price difference: ${candidate.priceDifference.toFixed(2)} (${candidate.priceDifferencePercent.toFixed(3)}%)`,
    `Execution delay: ${candidate.executionDelaySeconds}s`,
  ];
  return {
    alertId: alert.id,
    tradeId: trade.id,
    status: mode === 'manual' ? 'manually_linked' : 'matched',
    score: candidate.score,
    reasons:
      mode === 'manual'
        ? ['Manually linked by user', ...candidate.reasons, ...detailReasons]
        : [...candidate.reasons, ...detailReasons],
    priceDifference: candidate.priceDifference,
    priceDifferencePercent: candidate.priceDifferencePercent,
    executionDelaySeconds: candidate.executionDelaySeconds,
  };
}
