'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Trade,
  TradeInput,
  TradingAccount,
  TradingRules,
  UserProfile,
} from '@tradelog/shared-types';
import { DEFAULT_TRADING_RULES } from '@tradelog/shared-types';
import { computeTradeMetrics, resolveQuoteToAccountRate, resolveSpec } from '@tradelog/trading-engine';
import { createDemoDataset, demoFloatingPnl } from '@tradelog/analytics';
import { tradeFromRow, tradeToRow, accountFromRow, rulesFromRow } from './mappers';

const USER_KEY = 'tradelog_mobile_user';
const SIGNED_OUT_KEY = 'tradelog_mobile_signed_out';
const DATA_KEY = 'tradelog_mobile_dataset_v2';
const DRAFT_KEY = 'tradelog_mobile_draft';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const mobileDataMode: 'demo' | 'supabase' =
  process.env.EXPO_PUBLIC_DATA_MODE === 'supabase' &&
  supabaseUrl.startsWith('https://') &&
  supabaseKey.length > 20
    ? 'supabase'
    : 'demo';

export function getMobileSupabase(): SupabaseClient | null {
  if (mobileDataMode !== 'supabase') return null;
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
}

export function uuid(): string {
  const c = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface Dataset {
  account: TradingAccount;
  trades: Trade[];
  rules: TradingRules;
}

interface AppContextValue {
  mode: 'demo' | 'supabase';
  loading: boolean;
  user: UserProfile | null;
  account: TradingAccount | null;
  trades: Trade[];
  rules: TradingRules;
  floatingPnl: number;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  saveTrade: (input: TradeInput) => Promise<Trade>;
  deleteTrade: (id: string) => Promise<void>;
  duplicateTrade: (id: string) => Promise<Trade | null>;
  updateRules: (rules: TradingRules) => Promise<void>;
  resetDemo: () => Promise<void>;
  saveDraft: (values: object) => Promise<void>;
  loadDraft: () => Promise<object | null>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [account, setAccount] = useState<TradingAccount | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [rules, setRules] = useState<TradingRules>({ ...DEFAULT_TRADING_RULES });
  const [floatingPnl, setFloatingPnl] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const supabase = getMobileSupabase();
    if (mobileDataMode === 'demo') {
      let dataset: Dataset | null = null;
      try {
        const raw = await AsyncStorage.getItem(DATA_KEY);
        if (raw) dataset = JSON.parse(raw) as Dataset;
      } catch { /* ignore */ }
      if (!dataset) dataset = createDemoDataset();
      dataset.account.userId = user.id;
      dataset.trades = dataset.trades.map((t) => ({ ...t, userId: user.id }));
      setAccount(dataset.account);
      setTrades(dataset.trades);
      setRules(dataset.rules);
      setFloatingPnl(demoFloatingPnl(dataset.trades));
    } else if (supabase) {
      const [acc, tr, ru] = await Promise.all([
        supabase.from('trading_accounts').select('*').eq('user_id', user.id).limit(1),
        supabase.from('trades').select('*').eq('user_id', user.id).order('entry_at', { ascending: false }),
        supabase.from('trading_rules').select('*').eq('user_id', user.id).limit(1),
      ]);
      if (acc.data?.[0]) setAccount(accountFromRow(acc.data[0]));
      setTrades((tr.data ?? []).map(tradeFromRow));
      if (ru.data?.[0]) setRules(rulesFromRow(ru.data[0]));
      setFloatingPnl(0);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    let active = true;
    (async () => {
      const supabase = getMobileSupabase();
      if (mobileDataMode === 'demo') {
        const signedOut = await AsyncStorage.getItem(SIGNED_OUT_KEY);
        const raw = await AsyncStorage.getItem(USER_KEY);
        const stored = raw ? (JSON.parse(raw) as { email: string; fullName: string }) : null;
        const demo = stored ?? { email: 'demo@lejurnal.trading', fullName: 'Demo Trader' };
        if (!stored) await AsyncStorage.setItem(USER_KEY, JSON.stringify(demo));
        if (active) {
          setUser(signedOut === '1' ? null : { id: 'demo-user-0000-0000-0000-000000000001', email: demo.email, fullName: demo.fullName, timezone: 'UTC', baseCurrency: 'USD', createdAt: new Date().toISOString() });
          setLoading(false);
        }
        return;
      }
      if (!supabase) { setLoading(false); return; }
      const { data } = await supabase.auth.getSession();
      const u = data.session?.user;
      if (active && u) setUser({ id: u.id, email: u.email ?? '', fullName: u.user_metadata?.full_name ?? null, timezone: 'UTC', baseCurrency: 'USD', createdAt: u.created_at });
      if (active) setLoading(false);
      supabase.auth.onAuthStateChange((_e, session) => {
        const su = session?.user;
        setUser(su ? { id: su.id, email: su.email ?? '', fullName: su.user_metadata?.full_name ?? null, timezone: 'UTC', baseCurrency: 'USD', createdAt: su.created_at } : null);
      });
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const persist = useCallback(async (nextTrades: Trade[], nextAccount: TradingAccount | null, nextRules: TradingRules) => {
    if (!nextAccount) return;
    await AsyncStorage.setItem(DATA_KEY, JSON.stringify({ account: nextAccount, trades: nextTrades, rules: nextRules }));
    setFloatingPnl(demoFloatingPnl(nextTrades));
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (mobileDataMode === 'demo') {
      if (!email.includes('@') || password.length < 4) throw new Error('Enter a valid email and password (4+ characters).');
      const next = { email, fullName: 'Demo Trader' };
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
      await AsyncStorage.removeItem(SIGNED_OUT_KEY);
      setUser({ id: 'demo-user-0000-0000-0000-000000000001', email, fullName: next.fullName, timezone: 'UTC', baseCurrency: 'USD', createdAt: new Date().toISOString() });
      return;
    }
    const supabase = getMobileSupabase();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (mobileDataMode === 'demo') {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify({ email, fullName }));
      await AsyncStorage.removeItem(SIGNED_OUT_KEY);
      setUser({ id: 'demo-user-0000-0000-0000-000000000001', email, fullName, timezone: 'UTC', baseCurrency: 'USD', createdAt: new Date().toISOString() });
      return;
    }
    const supabase = getMobileSupabase();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await AsyncStorage.multiRemove([USER_KEY, DATA_KEY]);
    await AsyncStorage.setItem(SIGNED_OUT_KEY, '1');
    await getMobileSupabase()?.auth.signOut();
    setUser(null);
    setTrades([]);
    setAccount(null);
  }, []);

  const saveTrade = useCallback(async (input: TradeInput) => {
    if (!user) throw new Error('Sign in first.');
    const spec = resolveSpec(input.instrument);
    const conversion = resolveQuoteToAccountRate(spec, account?.currency ?? 'USD', null, input.entryPrice).rate;
    const contract = input.contractSize ?? spec.contractSize;
    const metrics = computeTradeMetrics(
      {
        side: input.side, entryPrice: input.entryPrice, exitPrice: input.exitPrice,
        lotSize: input.lotSize, contractSize: input.contractSize, quantity: input.quantity,
        stopLoss: input.stopLoss, takeProfit: input.takeProfit, commission: input.commission,
        swap: input.swap, fundingFee: input.fundingFee, status: input.status, riskPercent: input.riskPercent,
      },
      contract, conversion, account?.balance ?? 0,
    );
    const now = new Date().toISOString();
    const trade: Trade = {
      ...input,
      id: input.id ?? uuid(),
      userId: user.id,
      accountId: account?.id ?? 'demo-account',
      instrument: input.instrument.toUpperCase(),
      contractSize: contract,
      grossPnl: metrics.grossPnl, netPnl: metrics.netPnl, initialRisk: metrics.initialRisk,
      rMultiple: metrics.rMultiple, riskPercent: input.riskPercent ?? metrics.riskPercent,
      commission: metrics.commission, swap: metrics.swap, fundingFee: metrics.fundingFee,
      mistakes: input.mistakes ?? [], tags: input.tags ?? [], createdAt: now, updatedAt: now,
    };
    if (mobileDataMode === 'demo') {
      const next = [trade, ...trades.filter((t) => t.id !== trade.id)];
      setTrades(next);
      const realized = next.filter((t) => t.status === 'closed').reduce((s, t) => s + (t.netPnl ?? 0), 0);
      const nextAccount = account ? { ...account, balance: Number((account.initialBalance + realized).toFixed(2)) } : null;
      if (nextAccount) setAccount(nextAccount);
      await persist(next, nextAccount, rules);
    } else {
      const supabase = getMobileSupabase();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.from('trades').upsert(tradeToRow(trade), { onConflict: 'id' });
      if (error) throw new Error(error.message);
      await refresh();
    }
    return trade;
  }, [user, account, trades, rules, persist, refresh]);

  const deleteTrade = useCallback(async (id: string) => {
    if (mobileDataMode === 'demo') {
      const next = trades.filter((t) => t.id !== id);
      setTrades(next);
      await persist(next, account, rules);
      return;
    }
    const supabase = getMobileSupabase();
    if (!supabase) return;
    const { error } = await supabase.from('trades').delete().eq('id', id);
    if (error) throw new Error(error.message);
    setTrades((prev) => prev.filter((t) => t.id !== id));
  }, [trades, account, rules, persist]);

  const duplicateTrade = useCallback(async (id: string) => {
    const t = trades.find((x) => x.id === id);
    if (!t) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = t;
    return saveTrade({ ...rest, status: 'open', exitAt: null, exitPrice: null } as TradeInput);
  }, [trades, saveTrade]);

  const updateRules = useCallback(async (next: TradingRules) => {
    setRules(next);
    if (mobileDataMode === 'demo') {
      await persist(trades, account, next);
      return;
    }
    const supabase = getMobileSupabase();
    if (!supabase || !user) return;
    const { error } = await supabase.from('trading_rules').upsert({ user_id: user.id, ...next }, { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
  }, [trades, account, persist, user]);

  const resetDemo = useCallback(async () => {
    await AsyncStorage.removeItem(DATA_KEY);
    await refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      mode: mobileDataMode, loading, user, account, trades, rules, floatingPnl,
      signIn, signUp, signOut, refresh, saveTrade, deleteTrade, duplicateTrade,
      updateRules, resetDemo,
      saveDraft: async (values: object) => { await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(values)); },
      loadDraft: async () => {
        const raw = await AsyncStorage.getItem(DRAFT_KEY);
        return raw ? (JSON.parse(raw) as object) : null;
      },
    }),
    [loading, user, account, trades, rules, floatingPnl, signIn, signUp, signOut, refresh, saveTrade, deleteTrade, duplicateTrade, updateRules, resetDemo],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
