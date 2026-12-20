'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import type { TradingRules } from '@tradelog/shared-types';
import { tradingRulesSchema, type TradingRulesFormValues } from '@tradelog/validation';
import { DEFAULT_INSTRUMENTS, calculatePositionSize, computeRiskReward, requiredBalanceForRisk, resolveQuoteToAccountRate, resolveSpec } from '@tradelog/trading-engine';
import { computeRiskSnapshot } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Progress, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Switch } from '@/components/ui/primitives';
import { StatCard } from '@/components/dashboard/stat-card';
import { cn } from '@/lib/utils';

function CalcRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 py-1.5 text-xs last:border-0">
      <span className="text-muted">{label}</span><span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

export default function RiskPage() {
  const { trades, account, rules, floatingPnl, updateRules } = useData();
  const [symbol, setSymbol] = useState('EURUSD');
  const [balance, setBalance] = useState(String(account?.balance ?? 10000));
  const [riskPercent, setRiskPercent] = useState('1');
  const [entry, setEntry] = useState('1.085');
  const [stop, setStop] = useState('1.080');
  const [target, setTarget] = useState('1.095');
  const [lossAmount, setLossAmount] = useState('200');

  const spec = useMemo(() => resolveSpec(symbol), [symbol]);
  const size = useMemo(
    () =>
      calculatePositionSize({
        accountBalance: Number(balance) || 0,
        riskPercent: Number(riskPercent) || 0,
        entryPrice: Number(entry) || 0,
        stopLoss: Number(stop) || 0,
        takeProfit: Number(target) || null,
        contractSize: spec.contractSize,
        pipSize: spec.pipSize,
        tickSize: spec.tickSize,
        lotStep: spec.category === 'crypto' ? 0.001 : 0.01,
        lotPrecision: spec.category === 'crypto' ? 3 : 2,
        conversionRate: resolveQuoteToAccountRate(spec, account?.currency ?? 'USD', null, Number(entry)).rate,
      }),
    [balance, riskPercent, entry, stop, target, spec, account?.currency],
  );
  const rr = computeRiskReward({ entryPrice: Number(entry), stopLoss: Number(stop), takeProfit: Number(target) });
  const snapshot = useMemo(
    () =>
      account
        ? computeRiskSnapshot({ trades, account, rules, floatingPnl })
        : null,
    [trades, account, rules, floatingPnl],
  );

  const ruleForm = useForm<TradingRulesFormValues>({
    resolver: zodResolver(tradingRulesSchema),
    defaultValues: rules as TradingRulesFormValues,
  });
  // Keep the form in sync when rules load asynchronously.
  useEffect(() => {
    if (rules) ruleForm.reset(rules as TradingRulesFormValues);
  }, [rules]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = trades.filter((t) => t.status === 'open');
  const currency = account?.currency ?? 'USD';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Risk Management</h2>
        <p className="text-xs text-muted">Calculators and monitors only — LE JURNAL TRADING never places or modifies trades at your broker.</p>
      </div>

      {snapshot?.warnings.length ? (
        <Card className="border-loss/40 bg-loss/5">
          <CardContent className="flex items-start gap-3 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-loss" />
            <div>
              <p className="text-sm font-medium text-loss">Risk warnings</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted">
                {snapshot.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-profit/30 bg-profit/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm text-profit"><ShieldCheck className="h-5 w-5" /> No configured risk limits are currently breached.</CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open risk exposure" value={formatMoney(snapshot?.openRiskExposure ?? 0, currency)} sub={formatPercent(snapshot?.openRiskPercent ?? 0)} tone={(snapshot?.openRiskPercent ?? 0) > rules.maxTotalOpenRiskPercent ? 'loss' : 'default'} />
        <StatCard label="Daily P&L" value={formatSignedMoney(snapshot?.dailyPnl ?? 0, currency)} tone={snapshot && snapshot.dailyPnl >= 0 ? 'profit' : 'loss'} />
        <StatCard label="Daily loss limit" value={formatMoney(snapshot?.dailyLossLimit ?? 0, currency)} sub={formatPercent(rules.maxDailyLossPercent)} tone="loss" />
        <StatCard label="Current drawdown" value={formatMoney(snapshot?.currentDrawdown ?? 0, currency)} sub={`Max ${formatMoney(snapshot?.maxDrawdown ?? 0, currency)}`} tone={(snapshot?.currentDrawdown ?? 0) >= (snapshot?.drawdownLimit ?? 0) ? 'loss' : 'default'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Position Size Calculator</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Account balance"><Input value={balance} onChange={(e) => setBalance(e.target.value)} inputMode="decimal" /></Field>
              <Field label="Risk per trade %"><Input value={riskPercent} onChange={(e) => setRiskPercent(e.target.value)} inputMode="decimal" /></Field>
              <Field label="Instrument" className="col-span-2">
                <Select value={symbol} onChange={(e) => {
                  const s = e.target.value;
                  setSymbol(s);
                  const next = resolveSpec(s);
                  setEntry(String(next.pipSize < 0.001 ? 1.085 : next.category === 'crypto' ? 64500 : next.category === 'xauusd' ? 2340 : 1.085));
                  setStop(String(next.pipSize < 0.001 ? 1.080 : next.category === 'crypto' ? 63900 : next.category === 'xauusd' ? 2330 : 1.080));
                  setTarget(String(next.category === 'crypto' ? 65700 : next.category === 'xauusd' ? 2360 : 1.095));
                }}>
                  {DEFAULT_INSTRUMENTS.map((i) => <option key={i.symbol} value={i.symbol}>{i.symbol}</option>)}
                </Select>
              </Field>
              <Field label="Entry price"><Input value={entry} onChange={(e) => setEntry(e.target.value)} inputMode="decimal" /></Field>
              <Field label="Stop loss"><Input value={stop} onChange={(e) => setStop(e.target.value)} inputMode="decimal" /></Field>
              <Field label="Take profit"><Input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" /></Field>
            </div>
            <div className="rounded-md border border-border bg-secondary/40 p-3">
              <CalcRow label="Risk amount" value={formatMoney(size.riskAmount, currency)} />
              <CalcRow label="Stop distance" value={size.priceDistance.toFixed(5)} />
              <CalcRow label="Risk per lot" value={formatMoney(size.riskPerLot, currency)} />
              <CalcRow label="Position size" value={`${size.lotSize} lots (${size.units.toLocaleString()} units)`} />
              <CalcRow label="Actual risk" value={formatMoney(size.actualRisk, currency)} />
              <CalcRow label="Pip value / lot" value={formatMoney(size.pipValue, currency)} />
              <CalcRow label="Planned R:R" value={`${rr.toFixed(2)} : 1`} />
            </div>
            {size.warnings.length > 0 && <p className="text-[11px] text-loss">{size.warnings.join(' ')}</p>}
            <p className="text-[10px] text-muted/70">Template contract size: {spec.contractSize}. Verify against your broker before using.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Risk / Reward &amp; Risk %</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Field label="Loss amount at risk"><Input value={lossAmount} onChange={(e) => setLossAmount(e.target.value)} inputMode="decimal" /></Field>
            <div className="rounded-md border border-border bg-secondary/40 p-3">
              <CalcRow label="Risk % of balance" value={formatPercent((Number(lossAmount) / (Number(balance) || 1)) * 100)} />
              <CalcRow label="Required balance for 1% risk" value={formatMoney(requiredBalanceForRisk(lossAmount, 1), currency)} />
              <CalcRow label="Required balance for 2% risk" value={formatMoney(requiredBalanceForRisk(lossAmount, 2), currency)} />
              <CalcRow label="Planned R:R" value={`${rr.toFixed(2)} : 1`} />
              <CalcRow label="Reward at target" value={formatMoney((Number(target) - Number(entry)) * size.units, currency)} />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs"><span className="text-muted">Open risk usage</span><span>{formatPercent(snapshot?.openRiskPercent ?? 0)} / {formatPercent(rules.maxTotalOpenRiskPercent)}</span></div>
              <Progress value={Math.min(100, ((snapshot?.openRiskPercent ?? 0) / (rules.maxTotalOpenRiskPercent || 1)) * 100)} indicatorClassName={(snapshot?.openRiskPercent ?? 0) > rules.maxTotalOpenRiskPercent ? 'bg-loss' : 'bg-accent'} />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs"><span className="text-muted">Daily loss usage</span><span>{formatMoney(Math.abs(snapshot?.dailyPnl ?? 0), currency)} / {formatMoney(snapshot?.dailyLossLimit ?? 0, currency)}</span></div>
              <Progress value={Math.min(100, (Math.abs(snapshot?.dailyPnl ?? 0) / (snapshot?.dailyLossLimit || 1)) * 100)} indicatorClassName={snapshot?.lossLimitBreached ? 'bg-loss' : 'bg-profit'} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Configurable Risk Rules</CardTitle></CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={ruleForm.handleSubmit(async (values) => {
                try {
                  await updateRules(values as TradingRules);
                  toast.success('Risk rules saved');
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Could not save rules');
                }
              })}
            >
              <div className="grid grid-cols-2 gap-3">
                {([
                  ['maxRiskPerTradePercent', 'Max risk / trade %'],
                  ['maxDailyLossPercent', 'Daily loss limit %'],
                  ['maxDailyProfitTargetPercent', 'Daily profit target %'],
                  ['maxTotalOpenRiskPercent', 'Max open risk %'],
                  ['maxDrawdownPercent', 'Max drawdown %'],
                  ['maxConsecutiveLosses', 'Max consecutive losses'],
                ] as const).map(([name, label]) => (
                  <Field key={name} label={label} error={ruleForm.formState.errors[name]?.message}>
                    <Input type="number" step="any" {...ruleForm.register(name)} />
                  </Field>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <span className="text-xs text-muted">Require stop loss on every trade</span>
                <Switch checked={ruleForm.watch('requireStopLoss')} onCheckedChange={(v) => ruleForm.setValue('requireStopLoss', v)} />
              </div>
              <Button type="submit" size="sm" className="w-full">Save rules</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Open Risk Exposure</CardTitle></CardHeader>
        <CardContent>
          {open.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">No open positions recorded.</p>
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Instrument</TableHead><TableHead>Side</TableHead><TableHead className="text-right">Entry</TableHead><TableHead className="text-right">Stop</TableHead><TableHead className="text-right">Risk</TableHead><TableHead>Stop present</TableHead></TableRow></TableHeader>
              <TableBody>
                {open.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.instrument}</TableCell>
                    <TableCell>{t.side.toUpperCase()}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.entryPrice}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.stopLoss ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(t.initialRisk ?? 0, currency)}</TableCell>
                    <TableCell>{t.stopLoss ? <Badge variant="profit">yes</Badge> : <Badge variant="loss">no</Badge>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
            <span className="text-muted">Consecutive losses: <span className={cn(snapshot?.consecutiveLossBreached && 'text-loss')}>{snapshot?.consecutiveLosses ?? 0} / {rules.maxConsecutiveLosses}</span></span>
            <span className={cn('font-medium', pnlColorClass(snapshot?.dailyPnl ?? 0))}>Daily P&amp;L {formatSignedMoney(snapshot?.dailyPnl ?? 0, currency)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
