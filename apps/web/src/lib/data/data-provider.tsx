'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  Trade,
  TradeInput,
  TradingAccount,
  TradingRulePreferences,
  TradingRules,
} from '@tradelog/shared-types';
import {
  DEFAULT_RULE_PREFERENCES,
  DEFAULT_TRADING_RULES,
  normalizeRulePreferences,
} from '@tradelog/shared-types';
import {
  computeTradeMetrics,
  resolveQuoteToAccountRate,
  resolveSpec,
} from '@tradelog/trading-engine';
import { createDemoDataset, demoFloatingPnl } from '@tradelog/analytics';
import { getSupabaseClient, dataMode } from '@/lib/supabase/client';
import { useAuth } from '@/lib/auth/auth-provider';
import { accountFromRow, rulesFromRow, tradeFromRow, tradeToRow } from './mappers';

const DEMO_DATASET_KEY = 'tradelog_demo_dataset_v2';
const RULE_PREFERENCES_KEY = 'tradelog_rule_preferences_v1';

interface DemoDataset {
  account: TradingAccount;
  trades: Trade[];
  rules: TradingRules;
}

function loadDemoDataset(userId: string): DemoDataset {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_DATASET_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDataset;
        if (parsed?.account && Array.isArray(parsed.trades) && parsed.rules) return parsed;
      }
    } catch {
      // Fall through to a fresh dataset.
    }
  }
  const created = createDemoDataset();
  created.account.userId = userId;
  created.trades = created.trades.map((t) => ({ ...t, userId }));
  persistDemoDataset(created);
  return created;
}

function persistDemoDataset(dataset: DemoDataset): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DEMO_DATASET_KEY, JSON.stringify(dataset));
}

interface DataContextValue {
  mode: 'demo' | 'supabase';
  loading: boolean;
  error: string | null;
  account: TradingAccount | null;
  trades: Trade[];
  rules: TradingRules;
  floatingPnl: number;
  refresh: () => Promise<void>;
  saveTrade: (input: TradeInput) => Promise<Trade>;
  deleteTrade: (id: string) => Promise<void>;
  duplicateTrade: (id: string) => Promise<Trade | null>;
  updateRules: (rules: TradingRules) => Promise<void>;
  updateAccountCurrency: (currency: string) => Promise<void>;
  rulePreferences: TradingRulePreferences;
  updateRulePreferences: (preferences: TradingRulePreferences) => Promise<void>;
  resetDemo: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, isGuest } = useAuth();
  // Guest visitors use the local demo repository — never Supabase.
  const effectiveMode = isGuest ? 'demo' : dataMode;
  const [account, setAccount] = useState<TradingAccount | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [rules, setRules] = useState<TradingRules>({ ...DEFAULT_TRADING_RULES });
  const [rulePreferences, setRulePreferences] = useState<TradingRulePreferences>({ ...DEFAULT_RULE_PREFERENCES });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDemo = useCallback(
    (userId: string) => {
      const dataset = loadDemoDataset(userId);
      dataset.account.userId = userId;
      dataset.trades = dataset.trades.map((t) => ({ ...t, userId }));
      setAccount(dataset.account);
      setTrades(dataset.trades);
      setRules(dataset.rules);
      try {
        const raw = window.localStorage.getItem(RULE_PREFERENCES_KEY);
        setRulePreferences(raw ? normalizeRulePreferences(JSON.parse(raw)) : { ...DEFAULT_RULE_PREFERENCES });
      } catch {
        setRulePreferences({ ...DEFAULT_RULE_PREFERENCES });
      }
      setFloatingPnl(demoFloatingPnl(dataset.trades));
      setError(null);
    },
    [],
  );

  const [floatingPnl, setFloatingPnl] = useState(0);

  const loadSupabase = useCallback(
    async (userId: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      setError(null);
      const [accountRes, tradesRes, rulesRes] = await Promise.all([
        supabase.from('trading_accounts').select('*').eq('user_id', userId).limit(1),
        supabase.from('trades').select('*').eq('user_id', userId).order('entry_at', { ascending: false }),
        supabase.from('trading_rules').select('*').eq('user_id', userId).limit(1),
      ]);
      const firstError = accountRes.error ?? tradesRes.error ?? rulesRes.error;
      if (firstError) {
        setError(firstError.message);
        return;
      }
      let acc = accountRes.data?.[0] ? accountFromRow(accountRes.data[0]) : null;
      if (!acc) {
        const now = new Date().toISOString();
        const { data, error: insertError } = await supabase
          .from('trading_accounts')
          .insert({
            user_id: userId,
            name: 'Main Trading Account',
            broker: 'My Broker',
            currency: 'USD',
            initial_balance: 10000,
            balance: 10000,
            is_demo: false,
          })
          .select()
          .single();
        if (insertError) {
          setError(insertError.message);
          return;
        }
        acc = data ? accountFromRow(data) : null;
      }
      setAccount(acc);
      setTrades((tradesRes.data ?? []).map(tradeFromRow));
      if (rulesRes.data?.[0]) {
        setRules(rulesFromRow(rulesRes.data[0]));
        setRulePreferences(normalizeRulePreferences((rulesRes.data[0] as Record<string, unknown>).selected_rules));
      }
      else {
        const { data: inserted } = await supabase
          .from('trading_rules')
          .insert({ user_id: userId, ...DEFAULT_TRADING_RULES })
          .select()
          .single();
        if (inserted) setRules(rulesFromRow(inserted));
      }
      setFloatingPnl(0);
    },
    [],
  );

  const refresh = useCallback(async () => {
    if (!user) {
      setTrades([]);
      setAccount(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    if (effectiveMode === 'demo') loadDemo(user.id);
    else await loadSupabase(user.id);
    setLoading(false);
  }, [user, effectiveMode, loadDemo, loadSupabase]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const persistDemo = useCallback(
    (nextTrades: Trade[], nextAccount: TradingAccount | null, nextRules: TradingRules) => {
      if (!nextAccount) return;
      persistDemoDataset({ account: nextAccount, trades: nextTrades, rules: nextRules });
      setFloatingPnl(demoFloatingPnl(nextTrades));
    },
    [],
  );

  const saveTrade = useCallback(
    async (input: TradeInput): Promise<Trade> => {
      if (!user || !account) throw new Error('You must be signed in with an account.');
      const spec = resolveSpec(input.instrument);
      const conversion = resolveQuoteToAccountRate(
        spec,
        account.currency,
        input.conversionRate ?? null,
        input.entryPrice,
      ).rate;
      const contract = input.contractSize ?? spec.contractSize;
      const metrics = computeTradeMetrics(
        {
          side: input.side,
          entryPrice: input.entryPrice,
          exitPrice: input.exitPrice,
          lotSize: input.lotSize,
          contractSize: input.contractSize,
          quantity: input.quantity,
          stopLoss: input.stopLoss,
          takeProfit: input.takeProfit,
          commission: input.commission,
          swap: input.swap,
          fundingFee: input.fundingFee,
          status: input.status,
          riskPercent: input.riskPercent,
        },
        contract,
        conversion,
        account.balance,
      );
      const now = new Date().toISOString();
      const trade: Trade = {
        ...input,
        id: input.id ?? crypto.randomUUID(),
        userId: user.id,
        accountId: account.id,
        instrument: input.instrument.trim().toUpperCase(),
        contractSize: contract,
        grossPnl: metrics.grossPnl,
        netPnl: metrics.netPnl,
        initialRisk: metrics.initialRisk,
        rMultiple: metrics.rMultiple,
        riskPercent: input.riskPercent ?? metrics.riskPercent,
        commission: metrics.commission,
        swap: metrics.swap,
        fundingFee: metrics.fundingFee,
        tags: input.tags ?? [],
        mistakes: input.mistakes ?? [],
        createdAt: now,
        updatedAt: now,
      };

      if (effectiveMode === 'demo') {
        const next = [trade, ...trades.filter((t) => t.id !== trade.id)];
        setTrades(next);
        const nextAccount = { ...account, balance: recalcBalance(next, account) };
        setAccount(nextAccount);
        persistDemo(next, nextAccount, rules);
      } else {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error('Supabase is not configured.');
        const { data, error: dbError } = await supabase
          .from('trades')
          .upsert(tradeToRow(trade), { onConflict: 'id' })
          .select()
          .single();
        if (dbError) throw new Error(dbError.message);
        if (data) setTrades((prev) => [tradeFromRow(data), ...prev.filter((t) => t.id !== trade.id)]);
        await refresh();
      }
      return trade;
    },
    [user, account, trades, rules, effectiveMode, persistDemo, refresh],
  );

  const deleteTrade = useCallback(
    async (id: string) => {
      if (effectiveMode === 'demo') {
        const next = trades.filter((t) => t.id !== id);
        setTrades(next);
        if (account) {
          const nextAccount = { ...account, balance: recalcBalance(next, account) };
          setAccount(nextAccount);
          persistDemo(next, nextAccount, rules);
        }
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error: dbError } = await supabase.from('trades').delete().eq('id', id);
      if (dbError) throw new Error(dbError.message);
      setTrades((prev) => prev.filter((t) => t.id !== id));
    },
    [trades, account, rules, effectiveMode, persistDemo],
  );

  const duplicateTrade = useCallback(
    async (id: string) => {
      const original = trades.find((t) => t.id === id);
      if (!original) return null;
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = original;
      return saveTrade({ ...rest, instrument: original.instrument, status: 'open', exitAt: null, exitPrice: null } as TradeInput);
    },
    [trades, saveTrade],
  );

  const updateRules = useCallback(
    async (next: TradingRules) => {
      setRules(next);
      if (effectiveMode === 'demo') {
        if (account) persistDemoDataset({ account, trades, rules: next });
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase || !user) return;
      const { error: dbError } = await supabase
        .from('trading_rules')
        .upsert({ user_id: user.id, ...next }, { onConflict: 'user_id' });
      if (dbError) throw new Error(dbError.message);
    },
    [account, trades, user, effectiveMode],
  );

  const updateAccountCurrency = useCallback(
    async (currency: string) => {
      if (!account) throw new Error('No trading account available.');
      const nextAccount = { ...account, currency };
      if (effectiveMode === 'demo') {
        setAccount(nextAccount);
        persistDemo(trades, nextAccount, rules);
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error: dbError } = await supabase
        .from('trading_accounts')
        .update({ currency })
        .eq('id', account.id)
        .eq('user_id', account.userId);
      if (dbError) throw new Error(dbError.message);
      setAccount(nextAccount);
    },
    [account, trades, rules, effectiveMode, persistDemo],
  );

  const updateRulePreferences = useCallback(
    async (preferences: TradingRulePreferences) => {
      const normalized = normalizeRulePreferences(preferences);
      setRulePreferences(normalized);
      if (effectiveMode === 'demo') {
        window.localStorage.setItem(RULE_PREFERENCES_KEY, JSON.stringify(normalized));
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase || !user) throw new Error('Supabase is not configured.');
      const { error: dbError } = await supabase
        .from('trading_rules')
        .upsert(
          {
            user_id: user.id,
            ...DEFAULT_TRADING_RULES,
            selected_rules: normalized,
          },
          { onConflict: 'user_id' },
        );
      if (dbError) throw new Error(dbError.message);
    },
    [effectiveMode, user],
  );

  const resetDemo = useCallback(() => {
    if (!user) return;
    window.localStorage.removeItem(DEMO_DATASET_KEY);
    loadDemo(user.id);
  }, [user, loadDemo]);

  const value = useMemo(
    () => ({
      mode: effectiveMode,
      loading,
      error,
      account,
      trades,
      rules,
      floatingPnl,
      refresh,
      saveTrade,
      deleteTrade,
      duplicateTrade,
      updateRules,
      updateAccountCurrency,
      rulePreferences,
      updateRulePreferences,
      resetDemo,
    }),
    [effectiveMode, loading, error, account, trades, rules, floatingPnl, refresh, saveTrade, deleteTrade, duplicateTrade, updateRules, updateAccountCurrency, rulePreferences, updateRulePreferences, resetDemo],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

function recalcBalance(nextTrades: Trade[], account: TradingAccount): number {
  const realized = nextTrades
    .filter((t) => t.status === 'closed')
    .reduce((sum, t) => sum + (t.netPnl ?? 0), 0);
  return Number((account.initialBalance + realized).toFixed(2));
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
