'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import type { Trade, TradeInput } from '@tradelog/shared-types';
import {
  EMOTIONAL_CONDITIONS,
  MARKET_CATEGORIES,
  MARKET_CONDITIONS,
  SIDES,
  TIMEFRAMES,
  TRADE_STATUSES,
  TRADING_SESSIONS,
  TRADE_CONFIDENCE_OPTIONS,
} from '@tradelog/shared-types';
import {
  combineDateTime,
  splitDateTime,
  tradeFormSchema,
  type TradeFormValues,
} from '@tradelog/validation';
import {
  DEFAULT_INSTRUMENTS,
  calculatePositionSize,
  computeRiskReward,
  resolveQuoteToAccountRate,
  resolveSpec,
} from '@tradelog/trading-engine';
import { formatMoney } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { useI18n } from '@/lib/i18n';
import { Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Select, Textarea } from '@/components/ui/primitives';

function toFormValues(trade?: Trade): TradeFormValues {
  if (!trade) {
    const today = new Date().toISOString().slice(0, 10);
    return {
      instrument: 'EURUSD',
      marketCategory: 'forex',
      side: 'buy',
      timeframe: 'H1',
      session: 'london',
      entryDate: today,
      entryTime: '09:00',
      exitDate: today,
      exitTime: '10:00',
      entryPrice: 1.085,
      stopLoss: 1.08,
      takeProfit: 1.095,
      exitPrice: 1.09,
      lotSize: 0.1,
      quantity: null,
      contractSize: null,
      initialRisk: null,
      conversionRate: null,
      riskPercent: null,
      commission: 0,
      swap: 0,
      fundingFee: 0,
      strategy: 'Price Action',
      setup: '',
      entryReason: '',
      exitReason: '',
      marketCondition: 'trending_up',
      emotionalCondition: 'calm',
      confidence: null,
      mistakes: [],
      lessonsLearned: '',
      notes: '',
      tags: [],
      preTradeScreenshotUrl: '',
      postTradeScreenshotUrl: '',
      status: 'open',
    };
  }
  const entry = splitDateTime(trade.entryAt);
  const exit = splitDateTime(trade.exitAt);
  return {
    id: trade.id,
    instrument: trade.instrument,
    marketCategory: trade.marketCategory,
    side: trade.side,
    timeframe: trade.timeframe ?? '',
    session: trade.session ?? '',
    entryDate: entry.date,
    entryTime: entry.time,
    exitDate: exit.date || undefined,
    exitTime: exit.time || undefined,
    entryPrice: trade.entryPrice,
    stopLoss: trade.stopLoss,
    takeProfit: trade.takeProfit,
    exitPrice: trade.exitPrice,
    lotSize: trade.lotSize,
    quantity: trade.quantity,
    contractSize: trade.contractSize,
    initialRisk: trade.initialRisk,
    conversionRate: null,
    riskPercent: trade.riskPercent,
    commission: trade.commission,
    swap: trade.swap,
    fundingFee: trade.fundingFee,
    strategy: trade.strategy ?? '',
    setup: trade.setup ?? '',
    entryReason: trade.entryReason ?? '',
    exitReason: trade.exitReason ?? '',
    marketCondition: trade.marketCondition,
    emotionalCondition: trade.emotionalCondition,
    confidence: trade.confidence ?? null,
    mistakes: trade.mistakes,
    lessonsLearned: trade.lessonsLearned ?? '',
    notes: trade.notes ?? '',
    tags: trade.tags,
    preTradeScreenshotUrl: trade.preTradeScreenshotUrl ?? '',
    postTradeScreenshotUrl: trade.postTradeScreenshotUrl ?? '',
    status: trade.status,
  };
}

export function TradeForm({ trade }: { trade?: Trade }) {
  const router = useRouter();
  const { account, saveTrade } = useData();
  const { t } = useI18n();
  const form = useForm<TradeFormValues>({
    resolver: zodResolver(tradeFormSchema),
    defaultValues: toFormValues(trade),
  });
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = form;
  const values = watch();
  // UI-only toggle: advanced fields remain registered, so their values are
  // still saved even while hidden.
  const [showAdvanced, setShowAdvanced] = useState(false);

  const spec = useMemo(() => resolveSpec(values.instrument || 'EURUSD'), [values.instrument]);

  const preview = useMemo(() => {
    const entry = Number(values.entryPrice) || 0;
    const stop = Number(values.stopLoss) || 0;
    if (!entry || !stop) return null;
    return calculatePositionSize({
      accountBalance: account?.balance ?? 10000,
      riskAmount: Math.abs(entry - stop) * (Number(values.lotSize) || 0) * spec.contractSize,
      entryPrice: entry,
      stopLoss: stop,
      contractSize: spec.contractSize,
      conversionRate: resolveQuoteToAccountRate(
        spec,
        account?.currency ?? 'USD',
        values.conversionRate == null ? null : Number(values.conversionRate),
        Number(values.entryPrice),
      ).rate,
    });
  }, [values.entryPrice, values.stopLoss, values.lotSize, values.conversionRate, spec, account]);

  const rr = computeRiskReward({
    entryPrice: Number(values.entryPrice) || 0,
    stopLoss: values.stopLoss ? Number(values.stopLoss) : null,
    takeProfit: values.takeProfit ? Number(values.takeProfit) : null,
  });

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (v) => {
        try {
          const input: TradeInput = {
            ...(trade ? { id: trade.id } : {}),
            accountId: account?.id ?? 'demo-account-000-0000-0000-000000000001',
            instrument: v.instrument.trim().toUpperCase(),
            marketCategory: v.marketCategory,
            side: v.side,
            timeframe: v.timeframe || null,
            session: v.session || null,
            entryAt: combineDateTime(v.entryDate, v.entryTime),
            exitAt: v.exitDate && v.exitTime ? combineDateTime(v.exitDate, v.exitTime) : null,
            entryPrice: Number(v.entryPrice),
            stopLoss: v.stopLoss == null ? null : Number(v.stopLoss),
            takeProfit: v.takeProfit == null ? null : Number(v.takeProfit),
            exitPrice: v.exitPrice == null ? null : Number(v.exitPrice),
            lotSize: Number(v.lotSize),
            quantity: v.quantity == null ? null : Number(v.quantity),
            contractSize: v.contractSize == null ? null : Number(v.contractSize),
            initialRisk: v.initialRisk == null ? null : Number(v.initialRisk),
            conversionRate: v.conversionRate == null ? null : Number(v.conversionRate),
            riskPercent: v.riskPercent == null ? null : Number(v.riskPercent),
            commission: Number(v.commission) || 0,
            swap: Number(v.swap) || 0,
            fundingFee: Number(v.fundingFee) || 0,
            strategy: v.strategy || null,
            setup: v.setup || null,
            entryReason: v.entryReason || null,
            exitReason: v.exitReason || null,
            marketCondition: v.marketCondition ?? null,
            emotionalCondition: v.emotionalCondition ?? null,
            confidence: v.confidence ?? null,
            mistakes: v.mistakes ?? [],
            lessonsLearned: v.lessonsLearned || null,
            notes: v.notes || null,
            tags: v.tags ?? [],
            preTradeScreenshotUrl: v.preTradeScreenshotUrl || null,
            postTradeScreenshotUrl: v.postTradeScreenshotUrl || null,
            status: v.status,
          };
          const saved = await saveTrade(input);
          toast.success(trade ? 'Trade updated' : 'Trade created');
          router.push(`/trades/${saved.id}`);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Could not save trade');
        }
      })}
    >
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Entry transaksi</CardTitle>
            <p className="mt-0.5 text-[11px] text-muted">
              Isi bagian atas saja. Field lanjutan tersedia di bawah.
            </p>
          </div>
          {preview && (
            <p className="text-[11px] text-muted">
              Riset ukuran ini: <span className="font-semibold text-foreground">{formatMoney(preview.actualRisk, account?.currency)}</span>
              {' · '}R:R <span className="font-semibold text-foreground">{rr.toFixed(2)} : 1</span>
            </p>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          {/* ---------------- MAIN ENTRY VIEW ---------------- */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('form.instrument')} error={errors.instrument?.message} hint={`Template: ${spec.contractSize} unit/lot · pip ${spec.pipSize}`}>
              <Input list="instrument-options" aria-label={t('form.instrument')} {...register('instrument')} placeholder="EURUSD" />
              <datalist id="instrument-options">
                {DEFAULT_INSTRUMENTS.map((i) => <option key={i.symbol} value={i.symbol}>{i.name}</option>)}
              </datalist>
            </Field>
            <Field label="Posisi" error={errors.side?.message}>
              <Select {...register('side')}>
                <option value="buy">BUY — Beli</option>
                <option value="sell">SELL — Jual</option>
              </Select>
            </Field>
            <Field label="Emosi saat entry">
              <Select {...register('emotionalCondition')}>
                <option value="">—</option>
                {EMOTIONAL_CONDITIONS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
              </Select>
            </Field>
            <Field label="Seberapa yakin?">
              <Select {...register('confidence')}>
                <option value="">— Pilih —</option>
                {TRADE_CONFIDENCE_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('form.status')} error={errors.status?.message}>
              <Select {...register('status')}>{TRADE_STATUSES.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}</Select>
            </Field>
            <Field label={t('form.entryDate')} error={errors.entryDate?.message}>
              <Input type="date" {...register('entryDate')} />
            </Field>
            <Field label={t('form.entryTime')} error={errors.entryTime?.message}>
              <Input type="time" {...register('entryTime')} />
            </Field>
            <Field label={t('form.entryPrice')} error={errors.entryPrice?.message}>
              <Input type="number" step="any" aria-label="Entry price" {...register('entryPrice')} />
            </Field>
            <Field label={t('form.stopLoss')} error={errors.stopLoss?.message}>
              <Input type="number" step="any" aria-label={t('form.stopLoss')} {...register('stopLoss')} />
            </Field>
            <Field label={t('form.takeProfit')} error={errors.takeProfit?.message}>
              <Input type="number" step="any" aria-label={t('form.takeProfit')} {...register('takeProfit')} />
            </Field>
            <Field label={t('form.lotSize')} error={errors.lotSize?.message}>
              <Input type="number" step="any" aria-label={t('form.lotSize')} {...register('lotSize')} />
            </Field>
            <Field label={t('form.strategy')}>
              <Input {...register('strategy')} placeholder="Breakout" />
            </Field>
          </div>

          {/* ---------------- ADVANCED, BELOW ENTRY ---------------- */}
          <div className="border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg bg-surface/60 px-3 py-2 text-left text-[12px] font-semibold text-foreground transition-colors hover:bg-surface"
            >
              <span>{t('form.advanced')} — exit, biaya &amp; evaluasi</span>
              <span className="text-[11px] text-accent">{showAdvanced ? `▴ ${t('form.hideAdvanced')}` : `▾ ${t('form.showAdvanced')}`}</span>
            </button>

            {showAdvanced && (
              <div className="mt-4 space-y-5">
                {values.status !== 'open' && (
                  <section>
                    <p className="eyebrow mb-2">Exit</p>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <Field label={t('form.exitDate')} error={errors.exitDate?.message}>
                        <Input type="date" {...register('exitDate')} />
                      </Field>
                      <Field label={t('form.exitTime')}>
                        <Input type="time" {...register('exitTime')} />
                      </Field>
                      <Field label={t('form.exitPrice')} error={errors.exitPrice?.message}>
                        <Input type="number" step="any" aria-label="Exit price" {...register('exitPrice')} />
                      </Field>
                    </div>
                  </section>
                )}

                <section>
                  <p className="eyebrow mb-2">Posisi &amp; biaya</p>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Kategori pasar" error={errors.marketCategory?.message}>
                      <Select {...register('marketCategory')}>
                        {MARKET_CATEGORIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                      </Select>
                    </Field>
                    <Field label="Timeframe">
                      <Select {...register('timeframe')}>
                        <option value="">—</option>
                        {TIMEFRAMES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </Select>
                    </Field>
                    <Field label="Sesi trading">
                      <Select {...register('session')}>
                        <option value="">—</option>
                        {TRADING_SESSIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                      </Select>
                    </Field>
                    <Field label="Quantity (override)"><Input type="number" step="any" {...register('quantity')} /></Field>
                    <Field label="Contract size (override)"><Input type="number" step="any" {...register('contractSize')} /></Field>
                    <Field label="Initial risk"><Input type="number" step="any" {...register('initialRisk')} /></Field>
                    <Field label="Kurs ke akun (opsional)" hint="Kosongkan untuk otomatis. Contoh USD→IDR: 16200; akun cent otomatis 100.">
                      <Input type="number" step="any" {...register('conversionRate')} placeholder="otomatis" />
                    </Field>
                    <Field label="Risk %"><Input type="number" step="any" {...register('riskPercent')} /></Field>
                    <Field label="Komisi"><Input type="number" step="any" {...register('commission')} /></Field>
                    <Field label="Swap"><Input type="number" step="any" {...register('swap')} /></Field>
                    <Field label="Funding fee"><Input type="number" step="any" {...register('fundingFee')} /></Field>
                  </div>
                </section>

                <section>
                  <p className="eyebrow mb-2">Evaluasi</p>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Setup"><Input {...register('setup')} placeholder="Retest" /></Field>
                    <Field label="Kondisi pasar">
                      <Select {...register('marketCondition')}>
                        <option value="">—</option>
                        {MARKET_CONDITIONS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                      </Select>
                    </Field>
                    <Field label="Kesalahan (pisah koma)" className="sm:col-span-2">
                      <Input
                        defaultValue={(trade?.mistakes ?? []).join(', ')}
                        onChange={(e) => form.setValue('mistakes', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                        placeholder="Moving stop loss, Oversized position"
                      />
                    </Field>
                    <Field label="Tag (pisah koma)" className="sm:col-span-2">
                      <Input
                        defaultValue={(trade?.tags ?? []).join(', ')}
                        onChange={(e) => form.setValue('tags', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                        placeholder="news, replay"
                      />
                    </Field>
                    <Field label="Alasan entry" className="sm:col-span-2"><Textarea {...register('entryReason')} placeholder="Mengapa Anda masuk?" /></Field>
                    <Field label="Alasan exit" className="sm:col-span-2"><Textarea {...register('exitReason')} placeholder="Mengapa Anda keluar?" /></Field>
                    <Field label="Pelajaran" className="sm:col-span-2"><Textarea {...register('lessonsLearned')} /></Field>
                    <Field label="Catatan" className="sm:col-span-2"><Textarea {...register('notes')} /></Field>
                    <Field label="Screenshot sebelum"><Input {...register('preTradeScreenshotUrl')} placeholder="https://…" /></Field>
                    <Field label="Screenshot sesudah"><Input {...register('postTradeScreenshotUrl')} placeholder="https://…" /></Field>
                  </div>
                </section>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('common.loading') : trade ? t('form.saveChanges') : t('form.createTrade')}
        </Button>
      </div>
    </form>
  );
}
